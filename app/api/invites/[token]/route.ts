import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { getOrgMemberLimitStatus } from "@/lib/billing/limits";

/**
 * GET /api/invites/[token]
 * Get invitation details (rate-limited, public endpoint)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  // Rate limit to prevent token enumeration
  const ipAddress =
    request.headers.get("x-forwarded-for") ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const rateLimitKey = `invite-detail:${ipAddress}`;

  if (!(await checkRateLimit(rateLimitKey, 20, 3600))) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      { status: 429 }
    );
  }

  const { token } = await params;

  try {
    const invitation = await prisma.invitation.findUnique({
      where: { token },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!invitation) {
      return NextResponse.json(
        { error: "Invitation not found" },
        { status: 404 }
      );
    }

    if (invitation.status !== "PENDING") {
      return NextResponse.json(
        {
          error: `Invitation is ${invitation.status.toLowerCase()}`,
          status: invitation.status,
        },
        { status: 400 }
      );
    }

    if (invitation.expiresAt < new Date()) {
      // Auto-mark as expired
      await prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: "EXPIRED" },
      });
      return NextResponse.json(
        { error: "Invitation has expired" },
        { status: 400 }
      );
    }

    // Return public invite details (no sensitive data)
    return NextResponse.json({
      inviteeEmail: invitation.inviteeEmail,
      organizationName: invitation.organization.name,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
    });
  } catch (error) {
    console.error("Get invitation error:", error);
    return NextResponse.json(
      { error: "Failed to fetch invitation" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/invites/[token]
 * Accept an invitation
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });
  const { token } = await params;

  if (!session?.user) {
    return NextResponse.json(
      {
        error: "Unauthorized: Please sign in to accept invitation",
        redirectTo: `/sign-in?callbackUrl=/verify-invite/${token}`,
      },
      { status: 401 }
    );
  }

  // Rate limit: 10 accept attempts per hour per user
  const rateLimitKey = `invite-accept:${session.user.id}`;
  if (!(await checkRateLimit(rateLimitKey, 10, 3600))) {
    return NextResponse.json(
      { error: "Too many accept attempts. Please try again later." },
      { status: 429 }
    );
  }

  try {
    const invitation = await prisma.invitation.findUnique({
      where: { token },
      include: { organization: true },
    });

    if (!invitation) {
      return NextResponse.json(
        { error: "Invitation not found" },
        { status: 404 }
      );
    }

    // Validation checks
    if (invitation.status !== "PENDING") {
      return NextResponse.json(
        { error: `Invitation is ${invitation.status.toLowerCase()}` },
        { status: 400 }
      );
    }

    if (invitation.expiresAt < new Date()) {
      await prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: "EXPIRED" },
      });
      return NextResponse.json(
        { error: "Invitation has expired" },
        { status: 400 }
      );
    }

    // Email must match
    if (
      invitation.inviteeEmail.toLowerCase() !==
      session.user.email.toLowerCase()
    ) {
      return NextResponse.json(
        {
          error: `This invitation is for ${invitation.inviteeEmail}. You are logged in as ${session.user.email}. Please sign out and sign in with ${invitation.inviteeEmail}.`,
        },
        { status: 403 }
      );
    }

    // Require verified email
    if (!session.user.emailVerified) {
      return NextResponse.json(
        {
          error: "Please verify your email before accepting invitations",
          action: "verify-email",
        },
        { status: 403 }
      );
    }

    // Check if organization is over member limit (downgrade scenario)
    const memberLimitStatus = await getOrgMemberLimitStatus(invitation.organizationId);
    if (memberLimitStatus.isOverLimit) {
      return NextResponse.json(
        {
          error: "Organization at member limit",
          message: `This organization has ${memberLimitStatus.currentCount} members but the owner's plan only allows ${memberLimitStatus.maxAllowed}. Contact the organization owner to upgrade their plan.`,
          upgradeRequired: true,
        },
        { status: 403 }
      );
    }

    // Transaction: Create or reactivate membership + update invitation
    // Moving membership check INSIDE transaction to prevent race condition
    let result;
    let alreadyMember = false;

    try {
      result = await prisma.$transaction(async (tx) => {
        // Check if already a member (inside transaction to prevent race condition)
        const existingMember = await tx.organizationMember.findUnique({
          where: {
            organizationId_userId: {
              organizationId: invitation.organizationId,
              userId: session.user.id,
            },
          },
        });

        let member;

        if (existingMember && !existingMember.deletedAt) {
          // Already a member, just mark invitation as accepted (idempotent)
          await tx.invitation.update({
            where: { id: invitation.id },
            data: { status: "ACCEPTED", acceptedAt: new Date() },
          });
          alreadyMember = true;
          return existingMember;
        } else if (existingMember && existingMember.deletedAt) {
          // Reactivate soft-deleted membership
          member = await tx.organizationMember.update({
            where: {
              organizationId_userId: {
                organizationId: invitation.organizationId,
                userId: session.user.id,
              },
            },
            data: {
              deletedAt: null,
              deletedById: null,
              role: invitation.role,
              invitedById: invitation.inviterUserId,
              invitedAt: invitation.createdAt,
              joinedAt: new Date(),
            },
          });
        } else {
          // Create new OrganizationMember
          member = await tx.organizationMember.create({
            data: {
              organizationId: invitation.organizationId,
              userId: session.user.id,
              role: invitation.role,
              invitedById: invitation.inviterUserId,
              invitedAt: invitation.createdAt,
              joinedAt: new Date(),
            },
          });
        }

        // Update invitation status
        await tx.invitation.update({
          where: { id: invitation.id },
          data: {
            status: "ACCEPTED",
            acceptedAt: new Date(),
          },
        });

        return member;
      });
    } catch (error: unknown) {
      // Handle unique constraint violation (race condition - concurrent requests)
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        // Member was created by concurrent request, fetch it and return success
        result = await prisma.organizationMember.findUnique({
          where: {
            organizationId_userId: {
              organizationId: invitation.organizationId,
              userId: session.user.id,
            },
          },
        });

        // Update invitation status (may already be updated, but safe to retry)
        await prisma.invitation.update({
          where: { id: invitation.id },
          data: { status: "ACCEPTED", acceptedAt: new Date() },
        });

        alreadyMember = true;
      } else {
        // Re-throw non-P2002 errors
        throw error;
      }
    }

    // If already a member, return early with specific message
    if (alreadyMember && result) {
      return NextResponse.json({
        success: true,
        alreadyMember: true,
        message: `You're already a member of ${invitation.organization.name}!`,
        organization: {
          id: invitation.organizationId,
          name: invitation.organization.name,
        },
        member: {
          id: result.id,
          role: result.role,
        },
      });
    }

    // Safety check: result should never be null at this point
    if (!result) {
      throw new Error("Failed to create or retrieve organization member");
    }

    // Audit log
    await createAuditLog({
      organizationId: invitation.organizationId,
      userId: session.user.id,
      action: "member.joined",
      entityType: "member",
      entityId: result.id,
      metadata: {
        invitationId: invitation.id,
        role: invitation.role,
      },
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "unknown",
      userAgent: request.headers.get("user-agent") || "unknown",
    });

    return NextResponse.json({
      success: true,
      message: `Successfully joined ${invitation.organization.name}! Welcome to the team.`,
      organization: {
        id: invitation.organizationId,
        name: invitation.organization.name,
      },
      member: {
        id: result.id,
        role: result.role,
      },
    });
  } catch (error) {
    console.error("Accept invitation error:", error);
    return NextResponse.json(
      { error: "Failed to accept invitation" },
      { status: 500 }
    );
  }
}
