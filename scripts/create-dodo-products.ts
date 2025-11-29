/**
 * Create DodoPayments Subscription Products
 *
 * One-time script to create subscription products in DodoPayments live mode.
 * Run with: bun run scripts/create-dodo-products.ts
 *
 * After running, update your .env with the new product IDs.
 */

import DodoPayments from "dodopayments";

// Check environment
const apiKey = process.env.DODO_PAYMENTS_API_KEY;
const environment = process.env.DODO_PAYMENTS_ENVIRONMENT as "test_mode" | "live_mode";

if (!apiKey) {
  console.error("❌ DODO_PAYMENTS_API_KEY is not set!");
  process.exit(1);
}

console.log(`\n🚀 Creating DodoPayments products in ${environment || "test_mode"} mode...\n`);

// Initialize DodoPayments client
const dodo = new DodoPayments({
  bearerToken: apiKey,
  environment: environment || "test_mode",
});

// Products to create matching your existing plans
const products = [
  {
    name: "KeyVault Pro Monthly",
    description: "For solo developers with multiple projects. 3 orgs, unlimited projects & secrets, 1 user, 90-day audit retention, API access, priority support.",
    price: 300, // $3.00 in cents
    billingCycle: "monthly" as const,
    slug: "pro-monthly",
    plan: "PRO",
    seats: 1,
  },
  {
    name: "KeyVault Pro Yearly",
    description: "For solo developers with multiple projects. 3 orgs, unlimited projects & secrets, 1 user, 90-day audit retention, API access, priority support. Save ~20% with yearly billing!",
    price: 2900, // $29.00 in cents
    billingCycle: "yearly" as const,
    slug: "pro-yearly",
    plan: "PRO",
    seats: 1,
  },
  {
    name: "KeyVault Team Monthly",
    description: "For small teams up to 10 members. 5 orgs, unlimited projects & secrets, project permissions, environment permissions, API access, priority support, 365-day audit retention.",
    price: 900, // $9.00 in cents
    billingCycle: "monthly" as const,
    slug: "team-monthly",
    plan: "TEAM",
    seats: 10,
  },
  {
    name: "KeyVault Team Yearly",
    description: "For small teams up to 10 members. 5 orgs, unlimited projects & secrets, project permissions, environment permissions, API access, priority support, 365-day audit retention. Save ~27% with yearly billing!",
    price: 7900, // $79.00 in cents
    billingCycle: "yearly" as const,
    slug: "team-yearly",
    plan: "TEAM",
    seats: 10,
  },
  {
    name: "KeyVault Team+ Monthly",
    description: "For growing teams up to 25 members. 10 orgs, unlimited projects & secrets, all Team features plus expanded team capacity.",
    price: 1900, // $19.00 in cents
    billingCycle: "monthly" as const,
    slug: "team-plus-monthly",
    plan: "TEAM_PLUS",
    seats: 25,
  },
  {
    name: "KeyVault Team+ Yearly",
    description: "For growing teams up to 25 members. 10 orgs, unlimited projects & secrets, all Team features plus expanded team capacity. Save ~35% with yearly billing!",
    price: 14900, // $149.00 in cents
    billingCycle: "yearly" as const,
    slug: "team-plus-yearly",
    plan: "TEAM_PLUS",
    seats: 25,
  },
];

interface CreatedProduct {
  slug: string;
  productId: string;
  plan: string;
  seats: number;
}

async function createProducts() {
  const createdProducts: CreatedProduct[] = [];
  const errors: Array<{ slug: string; error: string }> = [];

  for (const product of products) {
    try {
      console.log(`📦 Creating: ${product.name}...`);

      const response = await dodo.products.create({
        name: product.name,
        description: product.description,
        price: {
          currency: "USD",
          discount: 0,
          purchasing_power_parity: false,
          type: "recurring_price",
          payment_frequency_interval: product.billingCycle === "yearly" ? "Year" : "Month",
          payment_frequency_count: 1,
          subscription_period_interval: product.billingCycle === "yearly" ? "Year" : "Month",
          subscription_period_count: 1,
          price: product.price,
        },
        tax_category: "saas",
        metadata: {
          slug: product.slug,
          plan: product.plan,
          seats: product.seats.toString(),
        },
      });

      createdProducts.push({
        slug: product.slug,
        productId: response.product_id,
        plan: product.plan,
        seats: product.seats,
      });

      console.log(`   ✅ Created: ${response.product_id}`);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      errors.push({ slug: product.slug, error: errorMessage });
      console.error(`   ❌ Failed: ${errorMessage}`);
    }
  }

  // Print summary
  console.log("\n" + "=".repeat(60));
  console.log("📋 SUMMARY");
  console.log("=".repeat(60));

  if (createdProducts.length > 0) {
    console.log("\n✅ Successfully created products:\n");

    // Print environment variables format
    console.log("Add these to your .env and Vercel environment variables:\n");
    console.log("```");
    for (const p of createdProducts) {
      const envVar = `DODO_PRODUCT_${p.slug.toUpperCase().replace(/-/g, "_")}`;
      console.log(`${envVar}=${p.productId}`);
    }
    console.log("```\n");

    // Print PRODUCT_TO_PLAN mapping for dodo-client.ts
    console.log("Update PRODUCT_TO_PLAN in lib/billing/dodo-client.ts:\n");
    console.log("```typescript");
    console.log("// Direct mapping for webhook lookups");
    console.log("export const PRODUCT_TO_PLAN: Record<string, { plan: PlanType; seats: number }> = {");
    for (const p of createdProducts) {
      console.log(`  "${p.productId}": { plan: "${p.plan}", seats: ${p.seats} },`);
    }
    console.log("};");
    console.log("```");
  }

  if (errors.length > 0) {
    console.log("\n❌ Failed to create:\n");
    for (const e of errors) {
      console.log(`   - ${e.slug}: ${e.error}`);
    }
  }

  console.log("\n" + "=".repeat(60));
  console.log(`Total: ${createdProducts.length} created, ${errors.length} failed`);
  console.log("=".repeat(60) + "\n");
}

// Run the script
createProducts().catch((error) => {
  console.error("Script failed:", error);
  process.exit(1);
});
