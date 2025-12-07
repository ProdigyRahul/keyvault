import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { after } from "next/server";
import { sendEmail } from "@/lib/email";
import { getInviteEmailTemplate } from "@/lib/email-templates";
import { generateInviteToken, generateInviteCode } from "@/lib/crypto/tokens";
import { createAuditLog } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { canInviteMember } from "@/lib/billing/limits";
import { hasTeamFeatures } from "@/lib/billing/plans";
import { z } from "zod";

const createInviteSchema = z.object({
  inviteeEmail: z.string().email(),
});

/**
 * POST /api/organizations/[orgId]/invites
 * Create a new invitation (OWNER or ADMIN only)
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orgId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await params;

  try {
    const body = await request.json();
    const validation = createInviteSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { inviteeEmail } = validation.data;
    const role = "MEMBER"; // All new invites join as MEMBER - real permissions happen at project level

    // Check membership and permissions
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

    // Check plan allows team features (TEAM, TEAM_PLUS, ENTERPRISE)
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { currentPlan: true },
    });

    if (!user || !hasTeamFeatures(user.currentPlan)) {
      return NextResponse.json(
        {
          error: "Team plan required",
          message: "Upgrade to a Team plan to invite members",
          upgradeRequired: true,
        },
        { status: 403 }
      );
    }

    // Check member limit based on plan
    const limitCheck = await canInviteMember(session.user.id, orgId);
    if (!limitCheck.allowed) {
      return NextResponse.json(
        {
          error: "Member limit reached",
          message: limitCheck.reason,
          upgradeRequired: limitCheck.upgradeRequired,
          currentCount: limitCheck.currentCount,
          maxAllowed: limitCheck.maxAllowed,
        },
        { status: 403 }
      );
    }

    // Rate limiting: 50 invites per hour per user
    const rateLimitKey = `invite:${session.user.id}`;
    const rateLimitOk = await checkRateLimit(rateLimitKey, 50, 3600);
    if (!rateLimitOk) {
      return NextResponse.json(
        { error: "Rate limit exceeded: max 50 invites per hour" },
        { status: 429 }
      );
    }

    // Check if invitee is already a member
    const existingMember = await prisma.organizationMember.findFirst({
      where: {
        organizationId: orgId,
        user: { email: inviteeEmail.toLowerCase() },
        deletedAt: null,
      },
      include: { user: true },
    });

    if (existingMember) {
      return NextResponse.json(
        { error: `${inviteeEmail} is already a member` },
        { status: 400 }
      );
    }

    // IDEMPOTENT: Check for pending invitation
    const existingInvite = await prisma.invitation.findFirst({
      where: {
        organizationId: orgId,
        inviteeEmail: inviteeEmail.toLowerCase(),
        status: "PENDING",
        expiresAt: { gt: new Date() },
      },
    });

    if (existingInvite) {
      return NextResponse.json(
        {
          error: `A pending invitation already exists for ${inviteeEmail}`,
          inviteId: existingInvite.id,
        },
        { status: 400 }
      );
    }

    // Fetch organization for email
    const organization = await prisma.organization.findUnique({
      where: { id: orgId },
    });

    if (!organization) {
      return NextResponse.json(
        { error: "Organization not found" },
        { status: 404 }
      );
    }

    // Generate secure token and code
    const token = generateInviteToken();
    const code = generateInviteCode();

    // Create invitation
    const invitation = await prisma.invitation.create({
      data: {
        organizationId: orgId,
        inviterUserId: session.user.id,
        inviteeEmail: inviteeEmail.toLowerCase(),
        role,
        token,
        code,
        status: "PENDING",
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
        invitedById: session.user.id,
      },
    });

    // Audit log
    await createAuditLog({
      organizationId: orgId,
      userId: session.user.id,
      action: "member.invited",
      entityType: "invitation",
      entityId: invitation.id,
      metadata: {
        inviteeEmail,
        role,
      },
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "unknown",
      userAgent: request.headers.get("user-agent") || "unknown",
    });

    // Send email (non-blocking with after())
    after(async () => {
      await sendEmail({
        to: inviteeEmail,
        subject: `You've been invited to join ${organization.name} on KeyVault`,
        html: getInviteEmailTemplate({
          orgName: organization.name,
          inviterName: session.user.name || session.user.email,
          inviteLink: `${process.env.NEXT_PUBLIC_APP_URL}/verify-invite/${token}`,
          code,
          expiresAt: invitation.expiresAt,
        }),
      });
    });

    return NextResponse.json({
      success: true,
      invitation: {
        id: invitation.id,
        inviteeEmail: invitation.inviteeEmail,
        role: invitation.role,
        expiresAt: invitation.expiresAt,
        token: process.env.NODE_ENV === "development" ? token : undefined, // Only in dev
      },
    });
  } catch (error) {
    console.error("Create invitation error:", error);
    return NextResponse.json(
      { error: "Failed to create invitation" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/organizations/[orgId]/invites
 * List all invitations for an organization (OWNER or ADMIN only)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ orgId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await params;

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
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Fetch all invitations for this org (exclude sensitive token/code)
    const invitations = await prisma.invitation.findMany({
      where: { organizationId: orgId },
      select: {
        id: true,
        inviteeEmail: true,
        role: true,
        status: true,
        createdAt: true,
        expiresAt: true,
        acceptedAt: true,
        declinedAt: true,
        cancelledAt: true,
        invitedBy: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ invitations });
  } catch (error) {
    console.error("Get invitations error:", error);
    return NextResponse.json(
      { error: "Failed to fetch invitations" },
      { status: 500 }
    );
  }
}
