import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";

/**
 * POST /api/cron/cleanup
 * Cleanup expired invitations and key shares
 *
 * This endpoint should be called by Vercel Cron Jobs.
 * Configure in vercel.json:
 * {
 *   "crons": [{
 *     "path": "/api/cron/cleanup",
 *     "schedule": "0 3 * * *"
 *   }]
 * }
 */
export async function POST(request: NextRequest) {
  // Verify cron secret for security
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    console.error("CRON_SECRET not configured");
    return NextResponse.json(
      { error: "Server configuration error" },
      { status: 500 }
    );
  }

  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const results: Record<string, number> = {};

  try {
    // 1. Clean up expired invitations (mark as EXPIRED)
    const expiredInvitations = await prisma.invitation.updateMany({
      where: {
        status: "PENDING",
        expiresAt: { lt: now },
      },
      data: {
        status: "EXPIRED",
      },
    });
    results.expiredInvitations = expiredInvitations.count;

    // 2. Delete very old expired/cancelled invitations (older than 30 days)
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const deletedInvitations = await prisma.invitation.deleteMany({
      where: {
        status: { in: ["EXPIRED", "CANCELLED", "DECLINED"] },
        updatedAt: { lt: thirtyDaysAgo },
      },
    });
    results.deletedOldInvitations = deletedInvitations.count;

    // 3. Delete expired OrgKeyShares (unclaimed after 7 days)
    const deletedOrgKeyShares = await prisma.orgKeyShare.deleteMany({
      where: {
        expiresAt: { lt: now },
        claimedAt: null,
      },
    });
    results.deletedOrgKeyShares = deletedOrgKeyShares.count;

    // 4. Delete expired ProjectKeyShares (unclaimed after 7 days)
    const deletedProjectKeyShares = await prisma.projectKeyShare.deleteMany({
      where: {
        expiresAt: { lt: now },
        claimedAt: null,
      },
    });
    results.deletedProjectKeyShares = deletedProjectKeyShares.count;

    // 5. Clean up claimed key shares older than 30 days (no longer needed after claim)
    const deletedClaimedOrgKeyShares = await prisma.orgKeyShare.deleteMany({
      where: {
        claimedAt: { lt: thirtyDaysAgo },
      },
    });
    results.deletedClaimedOrgKeyShares = deletedClaimedOrgKeyShares.count;

    const deletedClaimedProjectKeyShares = await prisma.projectKeyShare.deleteMany({
      where: {
        claimedAt: { lt: thirtyDaysAgo },
      },
    });
    results.deletedClaimedProjectKeyShares = deletedClaimedProjectKeyShares.count;

    console.log("[Cron Cleanup] Results:", results);

    return NextResponse.json({
      success: true,
      timestamp: now.toISOString(),
      results,
    });
  } catch (error) {
    console.error("[Cron Cleanup] Error:", error);
    return NextResponse.json(
      { error: "Cleanup failed", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}

// Also support GET for manual testing in development
export async function GET(request: NextRequest) {
  // Only allow in development
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "Use POST with authorization in production" },
      { status: 405 }
    );
  }

  // For development, simulate the POST behavior
  return POST(request);
}
