/**
 * POST /api/cron/trial-expiry
 *
 * Vercel Cron job to auto-transition expired trials from PRO_TRIAL to FREE.
 *
 * This job runs every 6 hours and:
 * 1. Finds all users with expired PRO_TRIAL plans
 * 2. Updates their currentPlan to FREE
 * 3. Logs a BillingEvent for audit trail
 *
 * Authorization: Protected via CRON_SECRET header verification
 * Idempotency: Safe to run multiple times (only processes users not yet downgraded)
 *
 * Schedule: Every 6 hours (configured in vercel.json)
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";

// Structured logging helper (matching webhook pattern)
function logCron(
  level: "info" | "warn" | "error",
  message: string,
  data?: Record<string, unknown>
) {
  const prefix = `[TrialExpiryCron]`;
  const logData = data ? ` ${JSON.stringify(data)}` : "";
  if (level === "error") {
    console.error(`${prefix} ${message}${logData}`);
  } else if (level === "warn") {
    console.warn(`${prefix} ${message}${logData}`);
  } else {
    console.log(`${prefix} ${message}${logData}`);
  }
}

export async function GET(request: NextRequest) {
  const startTime = Date.now();

  try {
    // Verify CRON_SECRET authorization
    // Vercel Cron sends: Authorization: Bearer <CRON_SECRET>
    const authHeader = request.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret) {
      logCron("error", "CRON_SECRET not configured");
      return NextResponse.json(
        { error: "Cron secret not configured" },
        { status: 500 }
      );
    }

    if (authHeader !== `Bearer ${cronSecret}`) {
      logCron("warn", "Unauthorized cron request", {
        hasAuthHeader: !!authHeader,
      });
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    logCron("info", "Starting trial expiry check");

    const now = new Date();

    // Find all users with expired trials who DON'T have a paid subscription
    // Conditions:
    // 1. currentPlan is PRO_TRIAL
    // 2. trialEndsAt is in the past (expired)
    // 3. NOT soft-deleted (deletedAt is null)
    // 4. CRITICAL: No active paid subscription (prevents race condition with payments)
    const expiredTrialUsers = await prisma.user.findMany({
      where: {
        currentPlan: "PRO_TRIAL",
        trialEndsAt: {
          lt: now, // Trial end date is before now
        },
        deletedAt: null, // Don't process deleted users
        // CRITICAL FIX: Don't downgrade users who have an active paid subscription
        // This prevents race condition where payment webhook hasn't updated currentPlan yet
        // subscriptionStatus !== "ACTIVE" means: null, CANCELLED, EXPIRED, ON_HOLD, etc.
        NOT: {
          subscriptionStatus: "ACTIVE",
        },
      },
      select: {
        id: true,
        trialStartedAt: true,
        trialEndsAt: true,
        subscriptionId: true,
        subscriptionStatus: true,
      },
    });

    logCron("info", `Found ${expiredTrialUsers.length} users with expired trials`);

    if (expiredTrialUsers.length === 0) {
      return NextResponse.json({
        success: true,
        processed: 0,
        message: "No expired trials to process",
        durationMs: Date.now() - startTime,
      });
    }

    // Process each user individually to handle errors gracefully
    const results = {
      success: 0,
      failed: 0,
      skipped: 0,
      errors: [] as { userId: string; error: string }[],
    };

    for (const user of expiredTrialUsers) {
      try {
        // Update user plan and log event in a transaction
        // Idempotency check is inside transaction to prevent race conditions
        const result = await prisma.$transaction(async (tx) => {
          // Idempotency check: Verify this user hasn't already been processed
          // Check if we already have a trial.expired billing event for this user
          const existingEvent = await tx.billingEvent.findFirst({
            where: {
              userId: user.id,
              eventType: "trial.expired",
            },
          });

          if (existingEvent) {
            // Already processed, skip
            return { skipped: true, reason: "already_processed" };
          }

          // CRITICAL: Double-check user hasn't paid since we queried
          // This handles race condition where payment webhook runs between query and transaction
          const currentUser = await tx.user.findUnique({
            where: { id: user.id },
            select: {
              subscriptionStatus: true,
              currentPlan: true,
            },
          });

          if (currentUser?.subscriptionStatus === "ACTIVE") {
            // User paid between query and now - don't downgrade!
            return { skipped: true, reason: "has_active_subscription" };
          }

          if (currentUser?.currentPlan !== "PRO_TRIAL") {
            // User's plan changed (maybe upgraded or already downgraded)
            return { skipped: true, reason: "plan_changed" };
          }

          // Downgrade to FREE
          // Keep trialStartedAt and trialEndsAt for historical tracking
          await tx.user.update({
            where: { id: user.id },
            data: {
              currentPlan: "FREE",
              planSeats: 1,
            },
          });

          // Log billing event for audit trail
          await tx.billingEvent.create({
            data: {
              userId: user.id,
              eventType: "trial.expired",
              metadata: {
                previousPlan: "PRO_TRIAL",
                newPlan: "FREE",
                trialStartedAt: user.trialStartedAt?.toISOString(),
                trialEndsAt: user.trialEndsAt?.toISOString(),
                processedAt: now.toISOString(),
                processedBy: "cron:trial-expiry",
              },
            },
          });

          return { skipped: false };
        });

        if (result.skipped) {
          logCron("info", `Skipping user`, {
            userId: user.id,
            reason: result.reason,
          });
          results.skipped++;
          continue;
        }

        logCron("info", `Successfully downgraded user`, {
          userId: user.id,
          trialEndsAt: user.trialEndsAt?.toISOString(),
        });

        results.success++;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        logCron("error", `Failed to process user`, {
          userId: user.id,
          error: errorMessage,
        });
        results.failed++;
        results.errors.push({ userId: user.id, error: errorMessage });
      }
    }

    const durationMs = Date.now() - startTime;

    logCron("info", "Trial expiry check completed", {
      total: expiredTrialUsers.length,
      success: results.success,
      failed: results.failed,
      skipped: results.skipped,
      durationMs,
    });

    // Return success even if some users failed (partial success)
    // Vercel will retry if we return non-2xx
    return NextResponse.json({
      success: true,
      processed: results.success,
      failed: results.failed,
      skipped: results.skipped,
      total: expiredTrialUsers.length,
      durationMs,
      ...(results.errors.length > 0 && { errors: results.errors }),
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    logCron("error", "Trial expiry cron job failed", { error: errorMessage });

    return NextResponse.json(
      {
        error: "Cron job failed",
        message: errorMessage,
        durationMs: Date.now() - startTime,
      },
      { status: 500 }
    );
  }
}

// Also support POST for manual triggering or testing
export { GET as POST };
