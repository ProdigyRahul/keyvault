import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";

/**
 * POST /api/cron/cleanup-revoked-tokens
 * Permanently delete API tokens that have been revoked for more than 30 days
 *
 * This endpoint should be called by Vercel Cron Jobs.
 * Configure in vercel.json:
 * {
 *   "crons": [{
 *     "path": "/api/cron/cleanup-revoked-tokens",
 *     "schedule": "0 2 * * *"
 *   }]
 * }
 *
 * Schedule: Runs daily at 2 AM UTC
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
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  try {
    // Find and delete tokens revoked more than 30 days ago
    const result = await prisma.apiToken.deleteMany({
      where: {
        revokedAt: {
          lte: thirtyDaysAgo,
          not: null,
        },
      },
    });

    const deletedCount = result.count;

    if (deletedCount === 0) {
      console.log("[Cron Cleanup Revoked Tokens] No tokens to cleanup");
    } else {
      console.log(
        `[Cron Cleanup Revoked Tokens] Permanently deleted ${deletedCount} revoked tokens`
      );
    }

    return NextResponse.json({
      success: true,
      timestamp: now.toISOString(),
      results: {
        deletedTokens: deletedCount,
        cutoffDate: thirtyDaysAgo.toISOString(),
      },
    });
  } catch (error) {
    console.error("[Cron Cleanup Revoked Tokens] Error:", error);
    return NextResponse.json(
      {
        error: "Token cleanup failed",
        details: error instanceof Error ? error.message : "Unknown error",
      },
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
