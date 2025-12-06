/**
 * Subscription Sync Endpoint
 *
 * Fetches subscription status directly from DodoPayments API and updates local database.
 * Useful for:
 * - Local development (webhooks can't reach localhost)
 * - Recovery when webhooks fail
 * - Manual sync after checkout
 */

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import prisma from "@/lib/db";
import { getDodoClient, PRODUCT_TO_PLAN } from "@/lib/billing/dodo-client";
import { checkRateLimit } from "@/lib/rate-limit";
import type { PlanType, SubscriptionStatus } from "@/lib/generated/prisma";

export async function POST() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    // Rate limit: 10 requests per minute per user
    const allowed = await checkRateLimit(`billing-sync:${userId}`, 10, 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        { status: 429 }
      );
    }

    // Get user with DodoPayments customer ID
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        dodoCustomerId: true,
        currentPlan: true,
        subscriptionId: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (!user.dodoCustomerId) {
      return NextResponse.json({
        synced: false,
        message: "No DodoPayments customer ID found. Complete a checkout first.",
        plan: user.currentPlan,
      });
    }

    // Fetch subscriptions from DodoPayments
    const dodo = getDodoClient();

    let subscriptions;
    try {
      subscriptions = await dodo.subscriptions.list({
        customer_id: user.dodoCustomerId,
      });
    } catch (error) {
      console.error("Failed to fetch subscriptions from DodoPayments:", error);
      return NextResponse.json(
        { error: "Failed to fetch subscriptions from payment provider" },
        { status: 502 }
      );
    }

    // Find active or pending subscription (most recent first if multiple exist)
    // Pending = just created, waiting for first payment confirmation
    // Active = confirmed and running
    // On_hold = payment issues but still valid
    const activeSubscription = subscriptions.items
      ?.filter(
        (sub) => sub.status === "active" || sub.status === "on_hold" || sub.status === "pending"
      )
      ?.sort((a, b) => {
        // Sort by created_at descending to get most recent
        const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
        return dateB - dateA;
      })[0];

    if (!activeSubscription) {
      // No active subscription - user might have cancelled or expired
      // Only downgrade if they previously had a subscription
      if (user.subscriptionId) {
        await prisma.user.update({
          where: { id: userId },
          data: {
            currentPlan: "FREE",
            planSeats: 1,
            subscriptionStatus: "EXPIRED",
            subscriptionId: null,
            currentPeriodEnd: null,
            cancelAtPeriodEnd: false,
          },
        });

        return NextResponse.json({
          synced: true,
          message: "No active subscription found. Plan reset to FREE.",
          plan: "FREE",
          previousPlan: user.currentPlan,
        });
      }

      return NextResponse.json({
        synced: false,
        message: "No active subscription found.",
        plan: user.currentPlan,
      });
    }

    // Map product ID to plan
    const productId = activeSubscription.product_id;
    const planInfo = PRODUCT_TO_PLAN[productId];

    if (!planInfo) {
      console.error(`Unknown product ID: ${productId}`);
      return NextResponse.json(
        {
          error: `Unknown product ID: ${productId}. Check PRODUCT_TO_PLAN mapping.`,
          productId,
          availableProducts: Object.keys(PRODUCT_TO_PLAN),
        },
        { status: 400 }
      );
    }

    // Map DodoPayments status to our SubscriptionStatus enum
    const statusMap: Record<string, SubscriptionStatus> = {
      active: "ACTIVE",
      on_hold: "ON_HOLD",
      cancelled: "CANCELLED",
      expired: "EXPIRED",
      pending: "ACTIVE", // Treat pending as active for trial users
      failed: "EXPIRED",
    };

    const subscriptionStatus = statusMap[activeSubscription.status];
    if (!subscriptionStatus) {
      console.warn(`Unknown subscription status from DodoPayments: ${activeSubscription.status}`);
      return NextResponse.json(
        { error: `Unknown subscription status: ${activeSubscription.status}` },
        { status: 400 }
      );
    }

    // Determine if this is a trial
    const trialDays = activeSubscription.trial_period_days ?? 0;
    const isOnTrial = trialDays > 0;

    // Parse dates - DodoPayments may return timestamps as numbers or ISO strings
    const parseDate = (value: unknown): Date | null => {
      if (!value) return null;
      if (typeof value === "number") return new Date(value * 1000);
      if (typeof value === "string") return new Date(value);
      return null;
    };

    const nextBillingDate = parseDate(activeSubscription.next_billing_date);
    const prevBillingDate = parseDate(activeSubscription.previous_billing_date);
    const createdAt = parseDate(activeSubscription.created_at);
    const trialEndsAt = isOnTrial ? nextBillingDate : null;

    // Log when using fallback dates for observability
    if (!createdAt || !prevBillingDate) {
      console.warn(
        `Using fallback dates for subscription ${activeSubscription.subscription_id}:`,
        { hasCreatedAt: !!createdAt, hasPrevBillingDate: !!prevBillingDate }
      );
    }

    // Update user with subscription data
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        currentPlan: planInfo.plan as PlanType,
        planSeats: planInfo.seats,
        subscriptionId: activeSubscription.subscription_id,
        subscriptionStatus,
        subscriptionStartedAt: createdAt ?? new Date(),
        currentPeriodStart: prevBillingDate ?? createdAt ?? new Date(),
        currentPeriodEnd: nextBillingDate,
        cancelAtPeriodEnd: activeSubscription.cancel_at_next_billing_date ?? false,
        trialEndsAt,
        hasHadTrial: isOnTrial ? true : undefined,
      },
      select: {
        currentPlan: true,
        subscriptionStatus: true,
        trialEndsAt: true,
        currentPeriodEnd: true,
      },
    });

    return NextResponse.json({
      synced: true,
      message: `Subscription synced successfully. Plan: ${updatedUser.currentPlan}`,
      plan: updatedUser.currentPlan,
      previousPlan: user.currentPlan,
      subscriptionStatus: updatedUser.subscriptionStatus,
      trialEndsAt: updatedUser.trialEndsAt,
      currentPeriodEnd: updatedUser.currentPeriodEnd,
      subscriptionId: activeSubscription.subscription_id,
    });
  } catch (error) {
    console.error("Subscription sync error:", error);
    return NextResponse.json(
      { error: "Failed to sync subscription" },
      { status: 500 }
    );
  }
}
