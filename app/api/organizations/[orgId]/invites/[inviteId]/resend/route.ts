import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { after } from "next/server";
import { sendEmail } from "@/lib/email";
import { getInviteEmailTemplate } from "@/lib/email-templates";
import { generateInviteToken, generateInviteCode } from "@/lib/crypto/tokens";
import { createAuditLog } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";

/**
 * POST /api/organizations/[orgId]/invites/[inviteId]/resend
 * Resend an invitation (rotates token and extends expiry)
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orgId: string; inviteId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, inviteId } = await params;

  // Rate limit: 5 resends per hour per user per invitation
  const rateLimitKey = `invite-resend:${session.user.id}:${inviteId}`;
  if (!(await checkRateLimit(rateLimitKey, 5, 3600))) {
    return NextResponse.json(
      { error: "Too many resend attempts. Please try again later." },
      { status: 429 }
    );
  }

  try {
    // Check membership
    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: orgId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    if (!membership || !["OWNER", "ADMIN"].includes(membership.role)) {
      return NextResponse.json(
        { error: "Forbidden: OWNER or ADMIN required" },
        { status: 403 }
      );
    }

    // Fetch invitation
    const invitation = await prisma.invitation.findUnique({
      where: { id: inviteId },
      include: { organization: true },
    });

    if (!invitation || invitation.organizationId !== orgId) {
      return NextResponse.json(
        { error: "Invitation not found" },
        { status: 404 }
      );
    }

    if (invitation.status !== "PENDING") {
      return NextResponse.json(
        { error: `Cannot resend ${invitation.status.toLowerCase()} invitation` },
        { status: 400 }
      );
    }

    // Rotate token and extend expiry
    const newToken = generateInviteToken();
    const newCode = generateInviteCode();

    const updatedInvitation = await prisma.invitation.update({
      where: { id: inviteId },
      data: {
        token: newToken,
        code: newCode,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      },
    });

    // Audit log
    await createAuditLog({
      organizationId: orgId,
      userId: session.user.id,
      action: "member.invitation_resent",
      entityType: "invitation",
      entityId: invitation.id,
      metadata: {
        inviteeEmail: invitation.inviteeEmail,
      },
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "unknown",
      userAgent: request.headers.get("user-agent") || "unknown",
    });

    // Send email (non-blocking)
    after(async () => {
      await sendEmail({
        to: invitation.inviteeEmail,
        subject: `Reminder: You've been invited to join ${invitation.organization.name} on KeyVault`,
        html: getInviteEmailTemplate({
          orgName: invitation.organization.name,
          inviterName: session.user.name || session.user.email,
          role: invitation.role,
          inviteLink: `${process.env.NEXT_PUBLIC_APP_URL}/verify-invite/${newToken}`,
          code: newCode,
          expiresAt: updatedInvitation.expiresAt,
        }),
      });
    });

    return NextResponse.json({
      success: true,
      message: `Invitation resent to ${invitation.inviteeEmail}`,
    });
  } catch (error) {
    console.error("Resend invitation error:", error);
    return NextResponse.json(
      { error: "Failed to resend invitation" },
      { status: 500 }
    );
  }
}
