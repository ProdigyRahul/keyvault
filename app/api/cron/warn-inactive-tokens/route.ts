import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";

/**
 * POST /api/cron/warn-inactive-tokens
 * Warn about inactive non-expiring API tokens
 *
 * This endpoint should be called by Vercel Cron Jobs weekly.
 * Configure in vercel.json:
 * {
 *   "crons": [{
 *     "path": "/api/cron/warn-inactive-tokens",
 *     "schedule": "0 9 * * 1"
 *   }]
 * }
 * Schedule: 0 9 * * 1 (Runs at 9 AM UTC every Monday)
 *
 * Finds non-expiring tokens that:
 * - Are NOT revoked (revokedAt IS NULL)
 * - Were last used more than 30 days ago OR have never been used (lastUsedAt IS NULL AND createdAt > 30 days ago)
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
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  try {
    // Query non-expiring tokens that are inactive
    // A token is considered inactive if:
    // 1. It has never expired (expiresAt IS NULL)
    // 2. It is not revoked (revokedAt IS NULL)
    // 3. Either:
    //    - It was last used more than 30 days ago, OR
    //    - It has never been used AND was created more than 30 days ago
    const inactiveTokens = await prisma.apiToken.findMany({
      where: {
        expiresAt: null, // Non-expiring tokens only
        revokedAt: null, // Not revoked
        OR: [
          {
            // Last used more than 30 days ago
            lastUsedAt: {
              lt: thirtyDaysAgo,
            },
          },
          {
            // Never used AND created more than 30 days ago
            lastUsedAt: null,
            createdAt: {
              lt: thirtyDaysAgo,
            },
          },
        ],
      },
      select: {
        id: true,
        userId: true,
        name: true,
        tokenPrefix: true,
        lastUsedAt: true,
        createdAt: true,
        user: {
          select: {
            email: true,
          },
        },
      },
      orderBy: {
        userId: "asc",
      },
    });

    // Group tokens by userId
    const tokensByUser = new Map<string, number>();
    const userEmailMap = new Map<string, string>();

    for (const token of inactiveTokens) {
      const currentCount = tokensByUser.get(token.userId) || 0;
      tokensByUser.set(token.userId, currentCount + 1);
      userEmailMap.set(token.userId, token.user.email);
    }

    // Log warnings for each user with inactive tokens
    const tokensByUserArray: Array<{ userId: string; tokenCount: number }> = [];

    for (const [userId, tokenCount] of tokensByUser.entries()) {
      const userEmail = userEmailMap.get(userId);
      console.warn(
        `[Inactive Tokens Warning] User ${userEmail} (${userId}) has ${tokenCount} inactive non-expiring token${tokenCount > 1 ? "s" : ""}`
      );
      tokensByUserArray.push({ userId, tokenCount });
    }

    const results = {
      usersWithInactiveTokens: tokensByUser.size,
      totalInactiveTokens: inactiveTokens.length,
      tokensByUser: tokensByUserArray,
    };

    console.log("[Warn Inactive Tokens] Results:", results);

    return NextResponse.json({
      success: true,
      timestamp: now.toISOString(),
      results,
    });
  } catch (error) {
    console.error("[Warn Inactive Tokens] Error:", error);
    return NextResponse.json(
      {
        error: "Warning check failed",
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
