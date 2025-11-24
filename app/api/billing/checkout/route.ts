/**
 * Checkout Session API
 *
 * Creates a DodoPayments checkout session for plan upgrades
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import prisma from "@/lib/db";
import { dodoClient, DODO_PRODUCTS, type ProductSlug } from "@/lib/billing/dodo-client";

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
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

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

    // Create checkout session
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
      return_url: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/billing?success=true`,
      metadata: {
        userId: user.id,
        productSlug: fullSlug,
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
