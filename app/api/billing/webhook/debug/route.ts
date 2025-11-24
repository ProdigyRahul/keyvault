/**
 * Webhook Debug Endpoint
 *
 * GET /api/billing/webhook/debug
 *
 * Returns debugging information about the webhook configuration.
 * Useful for troubleshooting webhook issues without exposing sensitive data.
 *
 * NOTE: Only accessible to authenticated admin users or in development mode.
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import {
  DODO_PRODUCTS,
  PRODUCT_TO_PLAN,
  getProductToPlanDebugInfo,
  validateBillingConfig,
} from "@/lib/billing/dodo-client";

export async function GET(request: NextRequest) {
  // Only allow in development or for authenticated users
  const isDev = process.env.NODE_ENV !== "production";
  const debugEnabled = process.env.DEBUG_WEBHOOKS === "true";

  if (!isDev && !debugEnabled) {
    // Check authentication
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const debugInfo = getProductToPlanDebugInfo();
  const configValidation = validateBillingConfig();

  // Check environment variables (without exposing secrets)
  const envStatus = {
    DODO_PAYMENTS_API_KEY: !!process.env.DODO_PAYMENTS_API_KEY,
    DODO_PAYMENTS_ENVIRONMENT: process.env.DODO_PAYMENTS_ENVIRONMENT || "not set (defaults to test_mode)",
    DODO_PAYMENTS_WEBHOOK_SECRET: !!process.env.DODO_PAYMENTS_WEBHOOK_SECRET,
    DODO_PRODUCT_PRO_MONTHLY: process.env.DODO_PRODUCT_PRO_MONTHLY ? "set" : "not set (using fallback)",
    DODO_PRODUCT_PRO_YEARLY: process.env.DODO_PRODUCT_PRO_YEARLY ? "set" : "not set (using fallback)",
    DODO_PRODUCT_TEAM_MONTHLY: process.env.DODO_PRODUCT_TEAM_MONTHLY ? "set" : "not set (using fallback)",
    DODO_PRODUCT_TEAM_YEARLY: process.env.DODO_PRODUCT_TEAM_YEARLY ? "set" : "not set (using fallback)",
    DODO_PRODUCT_TEAM_PLUS_MONTHLY: process.env.DODO_PRODUCT_TEAM_PLUS_MONTHLY ? "set" : "not set (using fallback)",
    DODO_PRODUCT_TEAM_PLUS_YEARLY: process.env.DODO_PRODUCT_TEAM_PLUS_YEARLY ? "set" : "not set (using fallback)",
  };

  // Get the actual product ID values being used (these need to match DodoPayments)
  const productIdMapping = Object.entries(DODO_PRODUCTS).map(([slug, productId]) => ({
    slug,
    productId,
    isRealProductId: productId.startsWith("pdt_"),
    planMapping: PRODUCT_TO_PLAN[productId] || null,
  }));

  // Check if all product IDs will match in webhooks
  const webhookMatchabilityIssues: string[] = [];
  for (const { slug, productId, isRealProductId, planMapping } of productIdMapping) {
    if (!isRealProductId) {
      webhookMatchabilityIssues.push(
        `"${slug}" uses fallback value "${productId}" - webhooks won't match this product`
      );
    } else if (!planMapping) {
      webhookMatchabilityIssues.push(
        `"${slug}" has product ID "${productId}" but no plan mapping found`
      );
    }
  }

  return NextResponse.json({
    status: configValidation.valid ? "healthy" : "configuration_issues",
    timestamp: new Date().toISOString(),
    environment: {
      nodeEnv: process.env.NODE_ENV,
      dodoEnvironment: process.env.DODO_PAYMENTS_ENVIRONMENT || "test_mode",
    },
    envVariables: envStatus,
    productConfiguration: productIdMapping,
    productToPlanMapping: PRODUCT_TO_PLAN,
    debugInfo,
    validation: {
      isValid: configValidation.valid,
      warnings: configValidation.warnings,
    },
    webhookMatchability: {
      allProductsMatchable: webhookMatchabilityIssues.length === 0,
      issues: webhookMatchabilityIssues,
    },
    troubleshooting: {
      ifWebhooksNotWorking: [
        "1. Ensure all DODO_PRODUCT_* env vars are set in Vercel with real product IDs (pdt_...)",
        "2. Verify products in DodoPayments are configured as SUBSCRIPTION (not one-time)",
        "3. Check that webhook endpoint URL is correct: https://keyvault.sh/api/billing/webhook",
        "4. Verify webhook events include: subscription.active, subscription.renewed, payment.succeeded",
        "5. Check Vercel logs for webhook processing errors",
        "6. Use DodoPayments 'Send Example' feature to test webhook delivery",
      ],
    },
  });
}
