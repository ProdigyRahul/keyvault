import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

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
    });

    if (!membership) {
      return NextResponse.json(
        { error: "You are not a member of this organization" },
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
    const [membersWithVaultKeys, pendingKeyShares, usersWithKeypairs] =
      await Promise.all([
        prisma.userVaultKey.findMany({
          where: {
            organizationId: orgId,
            deletedAt: null,
          },
          select: { userId: true },
        }),
        prisma.orgKeyShare.findMany({
          where: {
            organizationId: orgId,
            claimedAt: null,
            expiresAt: { gt: new Date() },
          },
          select: {
            recipientUserId: true,
          },
        }),
        prisma.userKeyPair.findMany({
          where: {
            userId: {
              in: activeMemberUserIds,
            },
          },
          select: { userId: true },
        }),
      ]);

    const userIdsWithKeys = new Set(
      membersWithVaultKeys.map((uvk) => uvk.userId)
    );

    // Only consider pending key shares for active members (exclude removed users)
    const activeMemberUserIdSet = new Set(activeMemberUserIds);
    const userIdsWithPendingShare = new Set(
      pendingKeyShares
        .filter((share) => activeMemberUserIdSet.has(share.recipientUserId))
        .map((share) => share.recipientUserId)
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
      hasVaultKey: userIdsWithKeys.has(member.user.id),
      hasPendingKeyShare: userIdsWithPendingShare.has(member.user.id),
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
