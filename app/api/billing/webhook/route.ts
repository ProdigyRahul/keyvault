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
import { PRODUCT_TO_PLAN, getProductToPlanDebugInfo } from "@/lib/billing/dodo-client";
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

// Structured logging helper for webhook events
function logWebhook(level: "info" | "warn" | "error", message: string, data?: Record<string, unknown>) {
  const prefix = `[DodoWebhook]`;
  const logData = data ? ` ${JSON.stringify(data)}` : "";
  if (level === "error") {
    console.error(`${prefix} ${message}${logData}`);
  } else if (level === "warn") {
    console.warn(`${prefix} ${message}${logData}`);
  } else {
    console.log(`${prefix} ${message}${logData}`);
  }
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
      console.error("DODO_PAYMENTS_WEBHOOK_SECRET not configured");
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
      console.error("Webhook signature verification failed");
      return NextResponse.json(
        { error: "Invalid webhook signature" },
        { status: 401 }
      );
    }

    // Handle different event types
    const eventType = payload.type;
    const customerId = payload.data.customer?.customer_id;
    const subscriptionId = payload.data.subscription_id;
    const productId = payload.data.product_id;
    const productCart = payload.data.product_cart;

    logWebhook("info", `Received event: ${eventType}`, {
      customerId,
      subscriptionId,
      productId,
      productCartLength: productCart?.length,
      hasSubscription: !!subscriptionId,
    });

    // Debug: Log PRODUCT_TO_PLAN mapping for troubleshooting
    if (process.env.NODE_ENV !== "production" || process.env.DEBUG_WEBHOOKS === "true") {
      logWebhook("info", "PRODUCT_TO_PLAN mapping", getProductToPlanDebugInfo());
    }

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
        console.log(`Unhandled webhook event: ${eventType}`);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Webhook error:", error);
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
    console.error("No customer ID in subscription.active webhook");
    return;
  }

  // Find user by DodoPayments customer ID
  const user = await prisma.user.findFirst({
    where: { dodoCustomerId: customerId },
  });

  if (!user) {
    console.error(`User not found for customer ID: ${customerId}`);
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
      console.log(`Skipping duplicate subscription.active for subscription ${subscriptionId}`);
      return;
    }
  }

  // Determine plan from product ID
  const planInfo = productId ? PRODUCT_TO_PLAN[productId] : null;

  // Conservative fallback: prefer existing plan, then FREE (never silently over-provision)
  if (!planInfo && productId) {
    console.warn(`Unknown product ID in webhook: ${productId}. Keeping user's current plan.`);
  }
  const newPlan: PlanType = planInfo?.plan ?? user.currentPlan ?? "FREE";
  const seats = planInfo?.seats ?? user.planSeats ?? 1;

  // Calculate billing period (DodoPayments sends next_billing_date or we calculate from now)
  const now = new Date();
  const nextBillingDate = (data as Record<string, unknown>).next_billing_date
    ? new Date((data as Record<string, unknown>).next_billing_date as string)
    : null;

  // Update user's subscription status
  await prisma.user.update({
    where: { id: user.id },
    data: {
      currentPlan: newPlan,
      planSeats: seats,
      subscriptionId: subscriptionId || undefined,
      subscriptionStatus: "ACTIVE" as SubscriptionStatus,
      subscriptionStartedAt: user.subscriptionStartedAt || now, // Only set if not already set
      currentPeriodStart: now,
      currentPeriodEnd: nextBillingDate || undefined,
      trialStartedAt: null,
      trialEndsAt: null,
    },
  });

  // Log billing event
  await prisma.billingEvent.create({
    data: {
      userId: user.id,
      eventType: "subscription.active",
      dodoSubscriptionId: subscriptionId,
      metadata: data as object,
    },
  });

  console.log(`Subscription activated for user ${user.id}: ${newPlan}`);
}

async function handleSubscriptionRenewed(payload: WebhookPayload) {
  const { data } = payload;
  const subscriptionId = data.subscription_id;

  if (!subscriptionId) return;

  const user = await prisma.user.findFirst({
    where: { subscriptionId },
  });

  if (!user) {
    console.error(`User not found for subscription: ${subscriptionId}`);
    return;
  }

  // Calculate new billing period
  const now = new Date();
  const nextBillingDate = (data as Record<string, unknown>).next_billing_date
    ? new Date((data as Record<string, unknown>).next_billing_date as string)
    : null;

  // Update subscription status
  await prisma.user.update({
    where: { id: user.id },
    data: {
      subscriptionStatus: "ACTIVE",
      cancelAtPeriodEnd: false,
      currentPeriodStart: now,
      currentPeriodEnd: nextBillingDate || undefined,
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

  console.log(`Subscription renewed for user ${user.id}`);
}

async function handleSubscriptionOnHold(payload: WebhookPayload) {
  const { data } = payload;
  const subscriptionId = data.subscription_id;

  if (!subscriptionId) return;

  const user = await prisma.user.findFirst({
    where: { subscriptionId },
  });

  if (!user) return;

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

  console.log(`Subscription on hold for user ${user.id}`);
}

async function handleSubscriptionCancelled(payload: WebhookPayload) {
  const { data } = payload;
  const subscriptionId = data.subscription_id;

  if (!subscriptionId) return;

  const user = await prisma.user.findFirst({
    where: { subscriptionId },
  });

  if (!user) return;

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

  console.log(`Subscription cancelled for user ${user.id}`);
}

async function handleSubscriptionExpired(payload: WebhookPayload) {
  const { data } = payload;
  const subscriptionId = data.subscription_id;

  if (!subscriptionId) return;

  const user = await prisma.user.findFirst({
    where: { subscriptionId },
  });

  if (!user) return;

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

  console.log(`Subscription expired for user ${user.id}, downgraded to FREE`);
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

  console.log(`Plan changed for user ${user.id}: ${newPlan}`);
}

async function handlePaymentSucceeded(payload: WebhookPayload) {
  const { data } = payload;
  const customerId = data.customer?.customer_id;
  const paymentId = data.payment_id;
  const subscriptionId = data.subscription_id;

  if (!customerId) {
    logWebhook("error", "No customer ID in payment.succeeded webhook");
    return;
  }

  const user = await prisma.user.findFirst({
    where: { dodoCustomerId: customerId },
  });

  if (!user) {
    logWebhook("error", `User not found for customer ID: ${customerId}`);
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
      logWebhook("info", `Skipping duplicate payment.succeeded for payment ${paymentId}`);
      return;
    }
  }

  // Extract product ID from product_cart (used in one-time payments)
  // DodoPayments sends product_cart for one-time, product_id for subscriptions
  const productId = data.product_id || data.product_cart?.[0]?.product_id;

  logWebhook("info", "Processing payment.succeeded", {
    userId: user.id,
    paymentId,
    subscriptionId,
    productId,
    hasSubscription: !!subscriptionId,
    isOneTimePayment: !subscriptionId,
    currentPlan: user.currentPlan,
  });

  // DEFENSIVE FALLBACK: If this is a one-time payment (no subscription_id),
  // update the user's plan directly. This handles products that aren't
  // configured as subscriptions in DodoPayments.
  if (!subscriptionId && productId) {
    const planInfo = PRODUCT_TO_PLAN[productId];

    if (planInfo) {
      logWebhook("info", `One-time payment detected. Upgrading user to ${planInfo.plan}`, {
        userId: user.id,
        productId,
        plan: planInfo.plan,
      });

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
          trialStartedAt: null,
          trialEndsAt: null,
        },
      });

      logWebhook("info", `User ${user.id} upgraded to ${planInfo.plan} via one-time payment`);
    } else {
      logWebhook("warn", `Unknown product ID in one-time payment: ${productId}`, {
        userId: user.id,
        productId,
        availableProducts: Object.keys(PRODUCT_TO_PLAN),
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

  logWebhook("info", `Payment succeeded processed for user ${user.id}`);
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
      console.log(`Skipping duplicate payment.failed for payment ${paymentId}`);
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

  console.log(`Payment failed for user ${user.id}`);
}
