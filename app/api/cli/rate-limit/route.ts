/**
 * CLI Rate Limit Endpoint
 * GET - Get current rate limit usage for the authenticated user/token
 *
 * Returns rate limit quotas and current usage based on plan tier.
 * Supports both session auth (web) and token auth (CLI).
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { authenticateToken, isTokenAuthError, isTokenAuthSuccess } from "@/lib/auth/token-auth";

interface RateLimitInfo {
  plan: string;
  limits: {
    operation: string;
    requestsPerHour: number;
    requestsPerDay: number;
  }[];
  currentWindow: {
    startTime: string;
    endTime: string;
    durationMinutes: number;
  };
  usage: {
    operation: string;
    usedThisHour: number;
    remainingThisHour: number;
    percentageUsed: number;
  }[];
  nextReset: string;
}

// Rate limit configurations by plan
const RATE_LIMITS: Record<string, Record<string, { hourly: number; daily: number }>> = {
  FREE: {
    secret_pull: { hourly: 60, daily: 500 },
    secret_push: { hourly: 30, daily: 250 },
    token_create: { hourly: 5, daily: 20 },
  },
  PRO: {
    secret_pull: { hourly: 1000, daily: 10000 },
    secret_push: { hourly: 500, daily: 5000 },
    token_create: { hourly: 20, daily: 100 },
  },
  TEAM: {
    secret_pull: { hourly: 5000, daily: 50000 },
    secret_push: { hourly: 2500, daily: 25000 },
    token_create: { hourly: 50, daily: 500 },
  },
  TEAM_PLUS: {
    secret_pull: { hourly: 10000, daily: 100000 },
    secret_push: { hourly: 5000, daily: 50000 },
    token_create: { hourly: 100, daily: 1000 },
  },
  ENTERPRISE: {
    secret_pull: { hourly: 999999, daily: 999999 },
    secret_push: { hourly: 999999, daily: 999999 },
    token_create: { hourly: 999999, daily: 999999 },
  },
};

export async function GET(request: NextRequest): Promise<NextResponse<RateLimitInfo | { error: string }>> {
  // Authenticate user
  const tokenResult = await authenticateToken(request);

  let userId: string;

  if (isTokenAuthSuccess(tokenResult)) {
    userId = tokenResult.user.id;
  } else if (isTokenAuthError(tokenResult)) {
    return NextResponse.json(
      { error: tokenResult.error },
      { status: 401 }
    );
  } else {
    // Try session auth
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    userId = session.user.id;
  }

  try {
    // Get user's plan
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { currentPlan: true },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const plan = user.currentPlan;
    const limits = RATE_LIMITS[plan];
    const now = new Date();
    const hourStart = new Date(now.getTime() - 60 * 60 * 1000);
    const nextReset = new Date(hourStart.getTime() + 120 * 60 * 1000); // 2 hours later

    // For now, return mock usage data
    // In production, this would query from the rate limiter (Upstash)
    // For this implementation, we'll return the limits structure
    const usage = Object.entries(limits).map(([operation, config]) => ({
      operation,
      usedThisHour: 0, // Would be fetched from rate limiter
      remainingThisHour: config.hourly,
      percentageUsed: 0,
    }));

    const response: RateLimitInfo = {
      plan,
      limits: Object.entries(limits).map(([operation, config]) => ({
        operation,
        requestsPerHour: config.hourly,
        requestsPerDay: config.daily,
      })),
      currentWindow: {
        startTime: hourStart.toISOString(),
        endTime: new Date(hourStart.getTime() + 60 * 60 * 1000).toISOString(),
        durationMinutes: 60,
      },
      usage,
      nextReset: nextReset.toISOString(),
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("CLI rate limit error:", error);
    return NextResponse.json({ error: "Failed to get rate limit info" }, { status: 500 });
  }
}
