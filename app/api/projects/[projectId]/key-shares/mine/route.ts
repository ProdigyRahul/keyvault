import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

/**
 * GET /api/projects/[projectId]/key-shares/mine
 * Check for pending project key share for current user
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await params;

  try {
    // Find pending project key share for this user
    const keyShare = await prisma.projectKeyShare.findFirst({
      where: {
        projectId,
        recipientUserId: session.user.id,
        claimedAt: null, // Not yet claimed
        expiresAt: { gt: new Date() }, // Not expired
      },
      select: {
        id: true,
        rsaWrappedProjectKeyB64: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    if (!keyShare) {
      return NextResponse.json({
        hasPendingShare: false,
      });
    }

    return NextResponse.json({
      hasPendingShare: true,
      share: keyShare,
    });
  } catch (error) {
    console.error("Get pending project key share error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
