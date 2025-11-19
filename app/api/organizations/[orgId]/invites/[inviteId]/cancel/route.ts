import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";

/**
 * POST /api/organizations/[orgId]/invites/[inviteId]/cancel
 * Cancel a pending invitation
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
    });

    if (!invitation || invitation.organizationId !== orgId) {
      return NextResponse.json(
        { error: "Invitation not found" },
        { status: 404 }
      );
    }

    if (invitation.status !== "PENDING") {
      return NextResponse.json(
        { error: `Cannot cancel ${invitation.status.toLowerCase()} invitation` },
        { status: 400 }
      );
    }

    // Update invitation status
    await prisma.invitation.update({
      where: { id: inviteId },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
      },
    });

    // Audit log
    await createAuditLog({
      organizationId: orgId,
      userId: session.user.id,
      action: "member.invitation_cancelled",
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

    return NextResponse.json({
      success: true,
      message: "Invitation cancelled",
    });
  } catch (error) {
    console.error("Cancel invitation error:", error);
    return NextResponse.json(
      { error: "Failed to cancel invitation" },
      { status: 500 }
    );
  }
}
