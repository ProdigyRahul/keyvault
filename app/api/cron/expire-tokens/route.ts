import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { createAuditLog, AUDIT_ACTIONS } from "@/lib/audit";

/**
 * POST /api/cron/expire-tokens
 * Expire API tokens that have passed their expiration date
 *
 * This endpoint should be called by Vercel Cron Jobs.
 * Configure in vercel.json:
 * {
 *   "crons": [{
 *     "path": "/api/cron/expire-tokens",
 *     "schedule": "0 * * * *"
 *   }]
 * }
 *
 * Schedule: Runs hourly (at minute 0 of every hour)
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
  let expiredTokensCount = 0;
  let auditLogsCreated = 0;

  try {
    // Query all tokens that have expired and are not already revoked
    const expiredTokens = await prisma.apiToken.findMany({
      where: {
        expiresAt: {
          lte: now,
        },
        revokedAt: null,
      },
      select: {
        id: true,
        userId: true,
        tokenPrefix: true,
        name: true,
        expiresAt: true,
      },
    });

    expiredTokensCount = expiredTokens.length;

    if (expiredTokensCount === 0) {
      console.log("[Cron Expire Tokens] No expired tokens found");
      return NextResponse.json({
        success: true,
        timestamp: now.toISOString(),
        results: {
          expiredTokens: 0,
          auditLogsCreated: 0,
        },
      });
    }

    // Process each expired token
    for (const token of expiredTokens) {
      // Soft-delete the token by setting revokedAt
      await prisma.apiToken.update({
        where: { id: token.id },
        data: { revokedAt: now },
      });

      // Get user's organization for audit log
      const orgMember = await prisma.organizationMember.findFirst({
        where: {
          userId: token.userId,
          deletedAt: null,
        },
        select: {
          organizationId: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      // Create audit log if user has an organization
      if (orgMember) {
        await createAuditLog({
          organizationId: orgMember.organizationId,
          userId: token.userId,
          action: AUDIT_ACTIONS.TOKEN_EXPIRED,
          entityType: "api_token",
          entityId: token.id,
          metadata: {
            tokenPrefix: token.tokenPrefix,
            tokenName: token.name,
            expiresAt: token.expiresAt?.toISOString(),
            revokedAt: now.toISOString(),
          },
          source: "SYSTEM", // Cron job = system action
          ipAddress: null,
          userAgent: null,
        });
        auditLogsCreated++;
      }
    }

    console.log(
      `[Cron Expire Tokens] Expired ${expiredTokensCount} tokens, created ${auditLogsCreated} audit logs`
    );

    return NextResponse.json({
      success: true,
      timestamp: now.toISOString(),
      results: {
        expiredTokens: expiredTokensCount,
        auditLogsCreated,
      },
    });
  } catch (error) {
    console.error("[Cron Expire Tokens] Error:", error);
    return NextResponse.json(
      {
        error: "Token expiration failed",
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
