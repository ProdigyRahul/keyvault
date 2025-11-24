/**
 * DodoPayments Webhook Handler
 *
 * Handles subscription lifecycle events from DodoPayments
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
    console.log(`Processing webhook event: ${eventType}`);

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
  const productId = data.product_id;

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
  const productId = data.product_id;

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

  if (!customerId) return;

  const user = await prisma.user.findFirst({
    where: { dodoCustomerId: customerId },
  });

  if (!user) return;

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
      console.log(`Skipping duplicate payment.succeeded for payment ${paymentId}`);
      return;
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

  console.log(`Payment succeeded for user ${user.id}`);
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
