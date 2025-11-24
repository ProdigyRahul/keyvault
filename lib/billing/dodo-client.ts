/**
 * DodoPayments Client Configuration
 */

import DodoPayments from "dodopayments";
import type { PlanType } from "@/lib/generated/prisma";

// Initialize DodoPayments client lazily to avoid build-time errors
let _dodoClient: DodoPayments | null = null;

export function getDodoClient(): DodoPayments {
  if (!_dodoClient) {
    const apiKey = process.env.DODO_PAYMENTS_API_KEY;
    if (!apiKey) {
      throw new Error("DODO_PAYMENTS_API_KEY environment variable is required");
    }
    _dodoClient = new DodoPayments({
      bearerToken: apiKey,
      environment: (process.env.DODO_PAYMENTS_ENVIRONMENT as "test_mode" | "live_mode") || "test_mode",
    });
  }
  return _dodoClient;
}

// For backwards compatibility - but prefer using getDodoClient()
export const dodoClient = {
  get customers() {
    return getDodoClient().customers;
  },
  get checkoutSessions() {
    return getDodoClient().checkoutSessions;
  },
  get subscriptions() {
    return getDodoClient().subscriptions;
  },
  get payments() {
    return getDodoClient().payments;
  },
};

// Product slugs for checkout - these should match what you create in DodoPayments dashboard
export const DODO_PRODUCTS = {
  // Pro Plan
  "pro-monthly": process.env.DODO_PRODUCT_PRO_MONTHLY || "pro-monthly",
  "pro-yearly": process.env.DODO_PRODUCT_PRO_YEARLY || "pro-yearly",

  // Team Plan
  "team-monthly": process.env.DODO_PRODUCT_TEAM_MONTHLY || "team-monthly",
  "team-yearly": process.env.DODO_PRODUCT_TEAM_YEARLY || "team-yearly",

  // Team+ Plan
  "team-plus-monthly": process.env.DODO_PRODUCT_TEAM_PLUS_MONTHLY || "team-plus-monthly",
  "team-plus-yearly": process.env.DODO_PRODUCT_TEAM_PLUS_YEARLY || "team-plus-yearly",
} as const;

export type ProductSlug = keyof typeof DODO_PRODUCTS;

// Slug-to-plan metadata (source of truth for plan info)
const SLUG_TO_PLAN: Record<ProductSlug, { plan: PlanType; seats: number }> = {
  "pro-monthly": { plan: "PRO", seats: 1 },
  "pro-yearly": { plan: "PRO", seats: 1 },
  "team-monthly": { plan: "TEAM", seats: 10 },
  "team-yearly": { plan: "TEAM", seats: 10 },
  "team-plus-monthly": { plan: "TEAM_PLUS", seats: 25 },
  "team-plus-yearly": { plan: "TEAM_PLUS", seats: 25 },
};

// Map actual product IDs (from DODO_PRODUCTS values) to plan types
// This ensures webhook lookups work correctly when env vars override slugs
export const PRODUCT_TO_PLAN: Record<string, { plan: PlanType; seats: number }> =
  Object.entries(DODO_PRODUCTS).reduce(
    (acc, [slug, productId]) => {
      const planInfo = SLUG_TO_PLAN[slug as ProductSlug];
      if (planInfo) {
        acc[productId] = planInfo;
      }
      return acc;
    },
    {} as Record<string, { plan: PlanType; seats: number }>
  );

/**
 * Get debug info about PRODUCT_TO_PLAN mapping
 * Useful for troubleshooting webhook issues
 */
export function getProductToPlanDebugInfo(): Record<string, unknown> {
  const envVarStatus: Record<string, { value: string; isDefault: boolean }> = {};

  // Check which env vars are set vs using defaults
  const envVarNames: Record<string, string> = {
    "pro-monthly": "DODO_PRODUCT_PRO_MONTHLY",
    "pro-yearly": "DODO_PRODUCT_PRO_YEARLY",
    "team-monthly": "DODO_PRODUCT_TEAM_MONTHLY",
    "team-yearly": "DODO_PRODUCT_TEAM_YEARLY",
    "team-plus-monthly": "DODO_PRODUCT_TEAM_PLUS_MONTHLY",
    "team-plus-yearly": "DODO_PRODUCT_TEAM_PLUS_YEARLY",
  };

  for (const [slug, envVar] of Object.entries(envVarNames)) {
    const envValue = process.env[envVar];
    envVarStatus[slug] = {
      value: DODO_PRODUCTS[slug as ProductSlug],
      isDefault: !envValue,
    };
  }

  // Count how many are using default (fallback) values
  const usingDefaults = Object.values(envVarStatus).filter((v) => v.isDefault).length;

  return {
    productToPlan: PRODUCT_TO_PLAN,
    envVarStatus,
    totalProducts: Object.keys(PRODUCT_TO_PLAN).length,
    usingDefaultValues: usingDefaults,
    warning: usingDefaults > 0
      ? `${usingDefaults} product IDs are using default slugs instead of actual DodoPayments product IDs. Webhooks may fail to match products.`
      : null,
  };
}

/**
 * Validate billing configuration
 * Call this at app startup to catch configuration issues early
 */
export function validateBillingConfig(): { valid: boolean; warnings: string[] } {
  const warnings: string[] = [];

  // Check for default/fallback product IDs
  const productIds = Object.values(DODO_PRODUCTS);
  for (const [slug, productId] of Object.entries(DODO_PRODUCTS)) {
    // If product ID looks like a slug (no pdt_ prefix), it's using the fallback
    if (!productId.startsWith("pdt_")) {
      warnings.push(
        `Product "${slug}" is using fallback value "${productId}" instead of a real DodoPayments product ID. ` +
        `Set the environment variable to fix webhook matching.`
      );
    }
  }

  // Check if any products are configured
  const realProductIds = productIds.filter((id) => id.startsWith("pdt_"));
  if (realProductIds.length === 0) {
    warnings.push(
      "No real DodoPayments product IDs configured. All products are using fallback slugs. " +
      "Webhooks will not be able to match products to plans."
    );
  }

  return {
    valid: warnings.length === 0,
    warnings,
  };
}
