/**
 * Usage Stats API
 *
 * Returns current usage statistics for the user
 */

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { getUserUsageStats } from "@/lib/billing/limits";
import prisma from "@/lib/db";
import { getTrialDaysRemaining, isTrialActive } from "@/lib/billing/plans";

export async function GET() {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const usageStats = await getUserUsageStats(session.user.id);

    if (!usageStats) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Get additional subscription info
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        currentPlan: true,
        planSeats: true,
        trialStartedAt: true,
        trialEndsAt: true,
        subscriptionStatus: true,
        subscriptionStartedAt: true,
        currentPeriodStart: true,
        currentPeriodEnd: true,
        cancelAtPeriodEnd: true,
      },
    });

    // Determine if user has a team plan
    const hasTeamPlan = user?.currentPlan === "TEAM" ||
                        user?.currentPlan === "TEAM_PLUS" ||
                        user?.currentPlan === "ENTERPRISE";

    return NextResponse.json({
      ...usageStats,
      subscription: {
        plan: user?.currentPlan,
        seats: user?.planSeats,
        status: user?.subscriptionStatus,
        subscriptionStartedAt: user?.subscriptionStartedAt,
        currentPeriodStart: user?.currentPeriodStart,
        currentPeriodEnd: user?.currentPeriodEnd,
        cancelAtPeriodEnd: user?.cancelAtPeriodEnd,
        hasTeamPlan,
      },
      trial: {
        isActive: isTrialActive(user?.trialEndsAt || null),
        daysRemaining: getTrialDaysRemaining(user?.trialEndsAt || null),
        startsAt: user?.trialStartedAt,
        endsAt: user?.trialEndsAt,
      },
    });
  } catch (error) {
    console.error("Usage stats error:", error);
    return NextResponse.json(
      { error: "Failed to get usage stats" },
      { status: 500 }
    );
  }
}
