import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

/**
 * GET /api/organizations/[orgId]/key-shares/mine
 * Get pending key shares for the current user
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
    // Verify user is still an active org member
    const membership = await prisma.organizationMember.findFirst({
      where: {
        organizationId: orgId,
        userId: session.user.id,
        deletedAt: null,
      },
    });

    if (!membership) {
      return NextResponse.json(
        { error: "You are not a member of this organization" },
        { status: 403 }
      );
    }

    // Find pending key share
    const keyShare = await prisma.orgKeyShare.findFirst({
      where: {
        organizationId: orgId,
        recipientUserId: session.user.id,
        claimedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (!keyShare) {
      return NextResponse.json({ hasPendingShare: false });
    }

    return NextResponse.json({
      hasPendingShare: true,
      share: {
        id: keyShare.id,
        rsaWrappedOrgVaultKeyB64: keyShare.rsaWrappedOrgVaultKeyB64,
        expiresAt: keyShare.expiresAt,
      },
    });
  } catch (error) {
    console.error("Get pending key share error:", error);
    return NextResponse.json(
      { error: "Failed to fetch pending key share" },
      { status: 500 }
    );
  }
}
