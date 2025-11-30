/**
 * Checkout Session API
 *
 * Creates a DodoPayments checkout session for plan upgrades.
 * Supports native trials via trial_period_days for eligible users.
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import prisma from "@/lib/db";
import { dodoClient, DODO_PRODUCTS, type ProductSlug } from "@/lib/billing/dodo-client";
import { TRIAL_PERIOD_DAYS } from "@/lib/billing/plans";

export async function POST(request: NextRequest) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { productSlug, billingCycle = "monthly" } = body as {
      productSlug: string;
      billingCycle?: "monthly" | "yearly";
    };

    // Validate product slug (frontend sends complete slug from plan.productSlugs)
    const fullSlug = productSlug as ProductSlug;
    const productId = DODO_PRODUCTS[fullSlug];

    if (!productId) {
      return NextResponse.json(
        { error: "Invalid product" },
        { status: 400 }
      );
    }

    // Get user from database
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        email: true,
        name: true,
        dodoCustomerId: true,
        hasHadTrial: true,
        currentPlan: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Determine if this checkout should have a trial
    // Trial eligible: user hasn't had trial before AND is upgrading to PRO
    const isProPlan = fullSlug.startsWith("pro-");
    const shouldHaveTrial = !user.hasHadTrial && isProPlan;
    const trialDays = shouldHaveTrial ? TRIAL_PERIOD_DAYS : 0;

    // Create or get DodoPayments customer
    let customerId = user.dodoCustomerId;

    if (!customerId) {
      // Create customer in DodoPayments
      const customer = await dodoClient.customers.create({
        email: user.email,
        name: user.name || user.email,
      });

      customerId = customer.customer_id;

      // Save customer ID to user
      await prisma.user.update({
        where: { id: user.id },
        data: { dodoCustomerId: customerId },
      });
    }

    // Create checkout session with optional trial
    const checkoutSession = await dodoClient.checkoutSessions.create({
      customer: {
        customer_id: customerId,
      },
      product_cart: [
        {
          product_id: productId,
          quantity: 1,
        },
      ],
      // Add trial period for eligible users (DodoPayments native trial)
      ...(trialDays > 0 && {
        subscription_data: {
          trial_period_days: trialDays,
        },
      }),
      return_url: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/billing?success=true`,
      metadata: {
        userId: user.id,
        productSlug: fullSlug,
        hasTrial: shouldHaveTrial ? "true" : "false",
      },
    });

    return NextResponse.json({
      checkoutUrl: checkoutSession.checkout_url,
      sessionId: checkoutSession.session_id,
    });
  } catch (error) {
    console.error("Checkout error:", error);
    return NextResponse.json(
      { error: "Failed to create checkout session" },
      { status: 500 }
    );
  }
}
