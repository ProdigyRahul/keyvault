import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { checkMemberLimitBlock } from "@/lib/billing/limits";

/**
 * GET /api/organizations/[orgId]/members
 * List all organization members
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
      select: {
        role: true,
      },
    });

    if (!membership) {
      return NextResponse.json(
        { error: "You are not a member of this organization" },
        { status: 403 }
      );
    }

    // Restrict member list access to OWNER and ADMIN only
    if (!["OWNER", "ADMIN"].includes(membership.role)) {
      return NextResponse.json(
        { error: "Forbidden: Only OWNER or ADMIN can view team members" },
        { status: 403 }
      );
    }

    // Check member limit block (non-owners may be blocked if org is over limit)
    const memberBlock = await checkMemberLimitBlock(session.user.id, orgId);
    if (memberBlock.blocked) {
      return NextResponse.json(
        {
          error: "Team features unavailable",
          reason: "organization_over_member_limit",
          message: `Organization has ${memberBlock.status?.currentCount} members but the owner's plan allows ${memberBlock.status?.maxAllowed}. Contact the organization owner to upgrade.`,
          upgradeRequired: true,
          memberCount: memberBlock.status?.currentCount,
          maxAllowed: memberBlock.status?.maxAllowed,
        },
        { status: 403 }
      );
    }

    // Fetch all active members
    const members = await prisma.organizationMember.findMany({
      where: {
        organizationId: orgId,
        deletedAt: null,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const activeMemberUserIds = members.map((member) => member.userId);

    // Fetch related crypto state in parallel for performance
    const [
      pendingProjectKeyShares,
      membersWithProjectKeys,
      usersWithKeypairs,
    ] = await Promise.all([
        // Pending project key shares (for projects in this org)
        prisma.projectKeyShare.findMany({
          where: {
            project: { organizationId: orgId },
            claimedAt: null,
            expiresAt: { gt: new Date() },
          },
          select: {
            recipientUserId: true,
          },
        }),
        // Users with project access (for projects in this org)
        prisma.userProjectKey.findMany({
          where: {
            project: { organizationId: orgId },
          },
          select: { userId: true },
          distinct: ["userId"],
        }),
        // User keypairs
        prisma.userKeyPair.findMany({
          where: {
            userId: {
              in: activeMemberUserIds,
            },
          },
          select: { userId: true },
        }),
      ]);

    // Only consider pending key shares for active members (exclude removed users)
    const activeMemberUserIdSet = new Set(activeMemberUserIds);

    const userIdsWithPendingProjectShare = new Set(
      pendingProjectKeyShares
        .filter((share) => activeMemberUserIdSet.has(share.recipientUserId))
        .map((share) => share.recipientUserId)
    );

    const userIdsWithProjectAccess = new Set(
      membersWithProjectKeys.map((upk) => upk.userId)
    );

    // Users who have generated an RSA keypair (indicates they have logged in)
    const userIdsWithKeypair = new Set(
      usersWithKeypairs.map((uk) => uk.userId)
    );

    // Format response
    const formattedMembers = members.map((member) => ({
      id: member.id,
      userId: member.user.id,
      name: member.user.name,
      email: member.user.email,
      image: member.user.image,
      role: member.role,
      invitedById: member.invitedById,
      invitedAt: member.invitedAt,
      joinedAt: member.joinedAt,
      hasPendingProjectKeyShare: userIdsWithPendingProjectShare.has(
        member.user.id
      ),
      hasProjectAccess: userIdsWithProjectAccess.has(member.user.id),
      hasKeypair: userIdsWithKeypair.has(member.user.id),
      createdAt: member.createdAt,
    }));

    return NextResponse.json({ members: formattedMembers });
  } catch (error) {
    console.error("Get members error:", error);
    return NextResponse.json(
      { error: "Failed to fetch members" },
      { status: 500 }
    );
  }
}
