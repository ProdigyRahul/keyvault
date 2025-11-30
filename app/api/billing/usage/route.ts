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
import { getTrialState, hasTeamFeatures } from "@/lib/billing/plans";
import { getOrgMemberLimitStatus } from "@/lib/billing/limits";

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
        trialEndsAt: true,
        hasHadTrial: true,
        subscriptionStatus: true,
        subscriptionStartedAt: true,
        currentPeriodStart: true,
        currentPeriodEnd: true,
        cancelAtPeriodEnd: true,
      },
    });

    // Determine if user has a team plan (now includes PRO)
    const hasTeamPlan = hasTeamFeatures(user?.currentPlan || "FREE");

    // Get trial state using new DodoPayments-based logic
    const trialState = getTrialState({
      trialEndsAt: user?.trialEndsAt || null,
      subscriptionStatus: user?.subscriptionStatus || null,
      currentPlan: user?.currentPlan || "FREE",
    });

    // Get member limit status for user's primary organization
    const userOrg = await prisma.organizationMember.findFirst({
      where: { userId: session.user.id, deletedAt: null },
      select: { organizationId: true },
      orderBy: { createdAt: "asc" },
    });

    let memberLimit = { isOverLimit: false, currentCount: 0, maxAllowed: 1, overBy: 0 };
    if (userOrg) {
      memberLimit = await getOrgMemberLimitStatus(userOrg.organizationId);
    }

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
        isActive: trialState.isOnTrial,
        daysRemaining: trialState.daysRemaining,
        endsAt: trialState.trialEndsAt,
      },
      hasHadTrial: user?.hasHadTrial || false,
      memberLimit,
    });
  } catch (error) {
    console.error("Usage stats error:", error);
    return NextResponse.json(
      { error: "Failed to get usage stats" },
      { status: 500 }
    );
  }
}
