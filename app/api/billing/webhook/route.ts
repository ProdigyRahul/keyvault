/**
 * DodoPayments Webhook Handler
 *
 * Handles subscription lifecycle events from DodoPayments
 *
 * IMPORTANT: This handler supports both subscription and one-time payment products.
 * - Subscription products trigger subscription.active (preferred)
 * - One-time products only trigger payment.succeeded (fallback)
 */

import { NextRequest, NextResponse } from "next/server";
import { Webhook } from "standardwebhooks";
import prisma from "@/lib/db";
import { PRODUCT_TO_PLAN } from "@/lib/billing/dodo-client";
import type { PlanType, SubscriptionStatus } from "@/lib/generated/prisma";

// Webhook payload types
interface WebhookPayload {
  business_id: string;
  type: string;
  timestamp: string;
  data: {
    payload_type: string;
    customer?: {
      customer_id: string;
      email: string;
      name?: string;
    };
    subscription_id?: string;
    payment_id?: string;
    product_id?: string;
    product_cart?: Array<{
      product_id: string;
      quantity: number;
    }>;
    status?: string;
    total_amount?: number;
    currency?: string;
    [key: string]: unknown;
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const webhookId = request.headers.get("webhook-id");
    const webhookSignature = request.headers.get("webhook-signature");
    const webhookTimestamp = request.headers.get("webhook-timestamp");

    // Verify webhook signature
    if (!webhookId || !webhookSignature || !webhookTimestamp) {
      return NextResponse.json(
        { error: "Missing webhook headers" },
        { status: 401 }
      );
    }

    const webhookSecret = process.env.DODO_PAYMENTS_WEBHOOK_SECRET;
    if (!webhookSecret) {
      return NextResponse.json(
        { error: "Webhook secret not configured" },
        { status: 500 }
      );
    }

    // Verify signature using standardwebhooks
    const webhook = new Webhook(webhookSecret);
    let payload: WebhookPayload;

    try {
      payload = webhook.verify(body, {
        "webhook-id": webhookId,
        "webhook-signature": webhookSignature,
        "webhook-timestamp": webhookTimestamp,
      }) as WebhookPayload;
    } catch {
      return NextResponse.json(
        { error: "Invalid webhook signature" },
        { status: 401 }
      );
    }

    // Handle different event types
    const eventType = payload.type;

    switch (eventType) {
      case "subscription.active":
        await handleSubscriptionActive(payload);
        break;

      case "subscription.renewed":
        await handleSubscriptionRenewed(payload);
        break;

      case "subscription.on_hold":
        await handleSubscriptionOnHold(payload);
        break;

      case "subscription.cancelled":
        await handleSubscriptionCancelled(payload);
        break;

      case "subscription.expired":
        await handleSubscriptionExpired(payload);
        break;

      case "subscription.plan_changed":
        await handleSubscriptionPlanChanged(payload);
        break;

      case "payment.succeeded":
        await handlePaymentSucceeded(payload);
        break;

      case "payment.failed":
        await handlePaymentFailed(payload);
        break;

      default:
        console.log(`[Webhook] Unhandled event type: ${eventType}`);
        break;
    }

    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}

async function handleSubscriptionActive(payload: WebhookPayload) {
  const { data } = payload;
  const customerId = data.customer?.customer_id;
  const subscriptionId = data.subscription_id;
  // Extract product ID from either product_id or product_cart (some products use cart format)
  const productId = data.product_id || data.product_cart?.[0]?.product_id;

  if (!customerId) {
    return;
  }

  // Find user by DodoPayments customer ID
  const user = await prisma.user.findFirst({
    where: { dodoCustomerId: customerId },
  });

  if (!user) {
    return;
  }

  // Idempotency check: skip if we already processed this subscription activation
  if (subscriptionId) {
    const existingEvent = await prisma.billingEvent.findFirst({
      where: {
        userId: user.id,
        eventType: "subscription.active",
        dodoSubscriptionId: subscriptionId,
      },
    });
    if (existingEvent) {
      return;
    }
  }

  // Determine plan from product ID
  const planInfo = productId ? PRODUCT_TO_PLAN[productId] : null;

  // Conservative fallback: prefer existing plan, then FREE (never silently over-provision)
  const newPlan: PlanType = planInfo?.plan ?? user.currentPlan ?? "FREE";
  const seats = planInfo?.seats ?? user.planSeats ?? 1;

  // Calculate billing period (DodoPayments sends next_billing_date or we calculate from now)
  const now = new Date();
  const nextBillingDate = (data as Record<string, unknown>).next_billing_date
    ? new Date((data as Record<string, unknown>).next_billing_date as string)
    : null;

  // Extract trial info from DodoPayments response (native trials)
  const trialPeriodDays = (data as Record<string, unknown>).trial_period_days as number | undefined;
  const subscriptionStartedAt = (data as Record<string, unknown>).created_at
    ? new Date((data as Record<string, unknown>).created_at as string)
    : now;

  // Calculate trial end date if this subscription has a trial
  let trialEndsAt: Date | null = null;
  if (trialPeriodDays && trialPeriodDays > 0) {
    trialEndsAt = new Date(subscriptionStartedAt);
    trialEndsAt.setDate(trialEndsAt.getDate() + trialPeriodDays);
  }

  // Update user's subscription status
  await prisma.user.update({
    where: { id: user.id },
    data: {
      currentPlan: newPlan,
      planSeats: seats,
      subscriptionId: subscriptionId || undefined,
      subscriptionStatus: "ACTIVE" as SubscriptionStatus,
      subscriptionStartedAt: user.subscriptionStartedAt || subscriptionStartedAt,
      currentPeriodStart: now,
      currentPeriodEnd: nextBillingDate || undefined,
      // Trial tracking (DodoPayments native trials)
      trialEndsAt: trialEndsAt,
      // Mark user as having had a trial to prevent abuse
      ...(trialPeriodDays && trialPeriodDays > 0 && { hasHadTrial: true }),
    },
  });

  // Log billing event
  await prisma.billingEvent.create({
    data: {
      userId: user.id,
      eventType: "subscription.active",
      dodoSubscriptionId: subscriptionId,
      metadata: {
        ...data as object,
        trialPeriodDays: trialPeriodDays || 0,
        trialEndsAt: trialEndsAt?.toISOString() || null,
      },
    },
  });
}

async function handleSubscriptionRenewed(payload: WebhookPayload) {
  const { data } = payload;
  const subscriptionId = data.subscription_id;

  if (!subscriptionId) return;

  const user = await prisma.user.findFirst({
    where: { subscriptionId },
  });

  if (!user) {
    return;
  }

  // Idempotency check: skip if we already processed this renewal
  const existingEvent = await prisma.billingEvent.findFirst({
    where: {
      userId: user.id,
      eventType: "subscription.renewed",
      dodoSubscriptionId: subscriptionId,
    },
  });
  if (existingEvent) {
    return;
  }

  // Calculate new billing period
  const now = new Date();
  const nextBillingDate = (data as Record<string, unknown>).next_billing_date
    ? new Date((data as Record<string, unknown>).next_billing_date as string)
    : null;

  // Update subscription status
  // Clear trial end date - subscription has been renewed (trial converted to paid)
  await prisma.user.update({
    where: { id: user.id },
    data: {
      subscriptionStatus: "ACTIVE",
      cancelAtPeriodEnd: false,
      currentPeriodStart: now,
      currentPeriodEnd: nextBillingDate || undefined,
      trialEndsAt: null, // Trial is over, user is now a paying customer
    },
  });

  // Log billing event
  await prisma.billingEvent.create({
    data: {
      userId: user.id,
      eventType: "subscription.renewed",
      dodoSubscriptionId: subscriptionId,
      metadata: data as object,
    },
  });
}

async function handleSubscriptionOnHold(payload: WebhookPayload) {
  const { data } = payload;
  const subscriptionId = data.subscription_id;

  if (!subscriptionId) return;

  const user = await prisma.user.findFirst({
    where: { subscriptionId },
  });

  if (!user) return;

  // Idempotency check: skip if we already processed this on_hold event
  const existingEvent = await prisma.billingEvent.findFirst({
    where: {
      userId: user.id,
      eventType: "subscription.on_hold",
      dodoSubscriptionId: subscriptionId,
    },
  });
  if (existingEvent) {
    return;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      subscriptionStatus: "ON_HOLD",
    },
  });

  // Log billing event
  await prisma.billingEvent.create({
    data: {
      userId: user.id,
      eventType: "subscription.on_hold",
      dodoSubscriptionId: subscriptionId,
      metadata: data as object,
    },
  });
}

async function handleSubscriptionCancelled(payload: WebhookPayload) {
  const { data } = payload;
  const subscriptionId = data.subscription_id;

  if (!subscriptionId) return;

  const user = await prisma.user.findFirst({
    where: { subscriptionId },
  });

  if (!user) return;

  // Idempotency check: skip if we already processed this cancellation
  const existingEvent = await prisma.billingEvent.findFirst({
    where: {
      userId: user.id,
      eventType: "subscription.cancelled",
      dodoSubscriptionId: subscriptionId,
    },
  });
  if (existingEvent) {
    return;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      cancelAtPeriodEnd: true,
      subscriptionStatus: "CANCELLED",
    },
  });

  // Log billing event
  await prisma.billingEvent.create({
    data: {
      userId: user.id,
      eventType: "subscription.cancelled",
      dodoSubscriptionId: subscriptionId,
      metadata: data as object,
    },
  });
}

async function handleSubscriptionExpired(payload: WebhookPayload) {
  const { data } = payload;
  const subscriptionId = data.subscription_id;

  if (!subscriptionId) return;

  const user = await prisma.user.findFirst({
    where: { subscriptionId },
  });

  if (!user) return;

  // Idempotency check: skip if we already processed this expiration
  const existingEvent = await prisma.billingEvent.findFirst({
    where: {
      userId: user.id,
      eventType: "subscription.expired",
      dodoSubscriptionId: subscriptionId,
    },
  });
  if (existingEvent) {
    return;
  }

  // Downgrade to FREE
  await prisma.user.update({
    where: { id: user.id },
    data: {
      currentPlan: "FREE",
      planSeats: 1,
      subscriptionId: null,
      subscriptionStatus: "EXPIRED",
      cancelAtPeriodEnd: false,
      currentPeriodEnd: null,
      trialEndsAt: null, // Clear trial data on expiration
    },
  });

  // Log billing event
  await prisma.billingEvent.create({
    data: {
      userId: user.id,
      eventType: "subscription.expired",
      dodoSubscriptionId: subscriptionId,
      metadata: data as object,
    },
  });
}

async function handleSubscriptionPlanChanged(payload: WebhookPayload) {
  const { data } = payload;
  const subscriptionId = data.subscription_id;
  // Extract product ID from either product_id or product_cart (some products use cart format)
  const productId = data.product_id || data.product_cart?.[0]?.product_id;

  if (!subscriptionId) return;

  const user = await prisma.user.findFirst({
    where: { subscriptionId },
  });

  if (!user) return;

  // Idempotency check: skip if we already processed this plan change
  // Note: We include productId in metadata to distinguish different plan changes
  const existingEvent = await prisma.billingEvent.findFirst({
    where: {
      userId: user.id,
      eventType: "subscription.plan_changed",
      dodoSubscriptionId: subscriptionId,
    },
    orderBy: { createdAt: "desc" },
  });
  // Check if this exact plan change was already processed (same product)
  if (existingEvent) {
    const existingProductId = (existingEvent.metadata as Record<string, unknown>)?.product_id;
    if (existingProductId === productId) {
      return;
    }
  }

  // Determine new plan from product ID
  const planInfo = productId ? PRODUCT_TO_PLAN[productId] : null;
  const newPlan: PlanType = planInfo?.plan ?? user.currentPlan;
  const seats = planInfo?.seats ?? user.planSeats;

  await prisma.user.update({
    where: { id: user.id },
    data: {
      currentPlan: newPlan,
      planSeats: seats,
    },
  });

  // Log billing event
  await prisma.billingEvent.create({
    data: {
      userId: user.id,
      eventType: "subscription.plan_changed",
      dodoSubscriptionId: subscriptionId,
      metadata: data as object,
    },
  });
}

async function handlePaymentSucceeded(payload: WebhookPayload) {
  const { data } = payload;
  const customerId = data.customer?.customer_id;
  const paymentId = data.payment_id;
  const subscriptionId = data.subscription_id;

  if (!customerId) {
    return;
  }

  const user = await prisma.user.findFirst({
    where: { dodoCustomerId: customerId },
  });

  if (!user) {
    return;
  }

  // Idempotency check: skip if we already processed this payment
  if (paymentId) {
    const existingEvent = await prisma.billingEvent.findFirst({
      where: {
        userId: user.id,
        eventType: "payment.succeeded",
        dodoPaymentId: paymentId,
      },
    });
    if (existingEvent) {
      return;
    }
  }

  // Extract product ID from product_cart (used in one-time payments)
  // DodoPayments sends product_cart for one-time, product_id for subscriptions
  const productId = data.product_id || data.product_cart?.[0]?.product_id;

  // DEFENSIVE FALLBACK: If this is a one-time payment (no subscription_id),
  // update the user's plan directly. This handles products that aren't
  // configured as subscriptions in DodoPayments.
  if (!subscriptionId && productId) {
    const planInfo = PRODUCT_TO_PLAN[productId];

    if (planInfo) {
      const now = new Date();
      // For one-time payments, set period to 1 month (or could be handled differently)
      const oneMonthFromNow = new Date(now);
      oneMonthFromNow.setMonth(oneMonthFromNow.getMonth() + 1);

      await prisma.user.update({
        where: { id: user.id },
        data: {
          currentPlan: planInfo.plan,
          planSeats: planInfo.seats,
          subscriptionStatus: "ACTIVE" as SubscriptionStatus,
          subscriptionStartedAt: user.subscriptionStartedAt || now,
          currentPeriodStart: now,
          currentPeriodEnd: oneMonthFromNow,
          trialEndsAt: null, // Clear any trial state on successful payment
        },
      });
    }
  }

  // Log billing event
  await prisma.billingEvent.create({
    data: {
      userId: user.id,
      eventType: "payment.succeeded",
      dodoPaymentId: paymentId,
      amount: data.total_amount as number | undefined,
      currency: data.currency as string | undefined,
      metadata: data as object,
    },
  });
}

async function handlePaymentFailed(payload: WebhookPayload) {
  const { data } = payload;
  const customerId = data.customer?.customer_id;
  const paymentId = data.payment_id;

  if (!customerId) return;

  const user = await prisma.user.findFirst({
    where: { dodoCustomerId: customerId },
  });

  if (!user) return;

  // Idempotency check: skip if we already processed this payment failure
  if (paymentId) {
    const existingEvent = await prisma.billingEvent.findFirst({
      where: {
        userId: user.id,
        eventType: "payment.failed",
        dodoPaymentId: paymentId,
      },
    });
    if (existingEvent) {
      return;
    }
  }

  // Log billing event
  await prisma.billingEvent.create({
    data: {
      userId: user.id,
      eventType: "payment.failed",
      dodoPaymentId: paymentId,
      amount: data.total_amount as number | undefined,
      currency: data.currency as string | undefined,
      metadata: data as object,
    },
  });
}
