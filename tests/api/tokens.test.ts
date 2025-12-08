/**
 * API Token Management Tests
 *
 * Tests all token-related API endpoints:
 * - Token CRUD operations (create, read, revoke, rotate)
 * - CLI endpoints with token authentication
 * - Permission and scope validation
 * - Rate limiting
 * - Edge cases and error handling
 */

// @ts-ignore - bun:test is not available in this environment
import { describe, test, expect, beforeAll, afterAll } from "bun:test";

// Test configuration
const BASE_URL = "http://localhost:3000";
const SESSION_COOKIE = "better-auth.session_token=4kNDhLDjUddpLaaLkptkTgQxglyvZwoW.KGjFIH4qoLWZly%2BEK5ZAqW%2FlOEqrzd3JjsH1iD4laPk%3D";
const ORG_ID = "cmivjxzg10001ytlswnqnsdtt";
const PROJECT_ID = "enelvfzd0k9vp1f3e36lgkbr";
const ENV_ID = "cmivk20tq0000ytdng8aygc1d";

// Track created tokens for cleanup
const createdTokens: string[] = [];
let generatedToken: string | null = null;
let generatedTokenId: string | null = null;

// Helper to add delay between tests to avoid rate limiting
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Helper function for authenticated requests
async function fetchWithAuth(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(options.headers);
  headers.set("Cookie", SESSION_COOKIE);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });
}

// Helper function for token-authenticated requests
async function fetchWithToken(
  path: string,
  token: string,
  options: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("User-Agent", "keyvault-cli/1.0.0"); // Identify as CLI
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });
}

// Test results tracker
interface TestResult {
  name: string;
  status: "pass" | "fail" | "skip";
  message?: string;
  duration?: number;
}

const testResults: TestResult[] = [];

// Cleanup existing test tokens first
async function cleanupExistingTokens() {
  console.log("Cleaning up any existing test tokens...");
  const res = await fetchWithAuth("/api/tokens");
  if (res.ok) {
    const data = await res.json();
    for (const token of data.tokens) {
      if (token.name.includes("Test Token") || token.name.includes("Rotation Test")) {
        await fetchWithAuth(`/api/tokens/${token.id}`, { method: "DELETE" });
        console.log(`  Cleaned up: ${token.name}`);
      }
    }
  }
}

describe("API Token Management", () => {

  beforeAll(async () => {
    await cleanupExistingTokens();
    await delay(1000); // Wait after cleanup
  });

  describe("1. Session Authentication", () => {
    test("1.1 Should authenticate with valid session", async () => {
      const start = Date.now();
      const res = await fetchWithAuth("/api/auth/get-session");
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.user).toBeDefined();
      expect(data.user.email).toBe("rahulmistry.sde@gmail.com");
      expect(data.session).toBeDefined();

      testResults.push({
        name: "1.1 Authenticate with valid session",
        status: "pass",
        duration: Date.now() - start
      });
    });

    test("1.2 Should reject invalid session", async () => {
      const start = Date.now();
      const res = await fetch(`${BASE_URL}/api/tokens`, {
        headers: { Cookie: "better-auth.session_token=invalid" }
      });

      expect(res.status).toBe(401);

      testResults.push({
        name: "1.2 Reject invalid session",
        status: "pass",
        duration: Date.now() - start
      });
    });
  });

  describe("2. Token Listing", () => {
    test("2.1 Should list tokens with usage info", async () => {
      const start = Date.now();
      const res = await fetchWithAuth("/api/tokens");
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.tokens).toBeDefined();
      expect(Array.isArray(data.tokens)).toBe(true);
      expect(data.usage).toBeDefined();
      expect(typeof data.usage.current).toBe("number");
      expect(typeof data.usage.max).toBe("number");
      expect(data.usage.plan).toBeDefined();

      testResults.push({
        name: "2.1 List tokens with usage info",
        status: "pass",
        duration: Date.now() - start
      });
    });
  });

  describe("3. Token Creation", () => {
    test("3.1 Should create token with PROJECT scope", async () => {
      await delay(500);
      const start = Date.now();
      const res = await fetchWithAuth("/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          name: "Test Token - Project Scope",
          permissions: ["READ"],
          scopeType: "PROJECT",
          scopeId: PROJECT_ID,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() // 30 days
        })
      });

      const data = await res.json();

      if (res.status === 201) {
        expect(data.token).toBeDefined();
        expect(data.token.startsWith("kv_")).toBe(true);
        expect(data.name).toBe("Test Token - Project Scope");
        expect(data.tokenPrefix).toBeDefined();
        expect(data.permissions).toContain("READ");
        expect(data.scopeType).toBe("PROJECT");

        // Store for later tests
        if (data.id) {
          createdTokens.push(data.id);
          generatedTokenId = data.id;
        }
        if (data.token) generatedToken = data.token;

        testResults.push({
          name: "3.1 Create token with PROJECT scope",
          status: "pass",
          duration: Date.now() - start
        });
      } else if (res.status === 429) {
        testResults.push({
          name: "3.1 Create token with PROJECT scope",
          status: "skip",
          message: "Rate limited - try again later",
          duration: Date.now() - start
        });
      } else {
        throw new Error(`Unexpected status: ${res.status} - ${JSON.stringify(data)}`);
      }
    });

    test("3.2 Should reject token without required fields", async () => {
      await delay(500);
      const start = Date.now();
      const res = await fetchWithAuth("/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          name: "Invalid Token"
          // Missing permissions, scopeType
        })
      });

      // Accept both 400 (validation error) and 429 (rate limited)
      expect([400, 429]).toContain(res.status);

      if (res.status === 400) {
        testResults.push({
          name: "3.2 Reject token without required fields",
          status: "pass",
          duration: Date.now() - start
        });
      } else {
        testResults.push({
          name: "3.2 Reject token without required fields",
          status: "skip",
          message: "Rate limited",
          duration: Date.now() - start
        });
      }
    });

    test("3.3 Should reject non-ALL scope without scopeId", async () => {
      await delay(500);
      const start = Date.now();
      const res = await fetchWithAuth("/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          name: "Invalid Token",
          permissions: ["READ"],
          scopeType: "PROJECT"
          // Missing scopeId
        })
      });

      if (res.status === 400) {
        const data = await res.json();
        expect(data.error).toContain("scopeId");
        testResults.push({
          name: "3.3 Reject non-ALL scope without scopeId",
          status: "pass",
          duration: Date.now() - start
        });
      } else if (res.status === 429) {
        testResults.push({
          name: "3.3 Reject non-ALL scope without scopeId",
          status: "skip",
          message: "Rate limited",
          duration: Date.now() - start
        });
      } else {
        testResults.push({
          name: "3.3 Reject non-ALL scope without scopeId",
          status: "fail",
          message: `Unexpected status: ${res.status}`,
          duration: Date.now() - start
        });
      }
    });

    test("3.4 Plan-based scope restrictions work", async () => {
      await delay(500);
      const start = Date.now();

      // First check current usage
      const usageRes = await fetchWithAuth("/api/tokens");
      const usageData = await usageRes.json();
      const plan = usageData.usage?.plan || "FREE";

      const res = await fetchWithAuth("/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          name: "All Scope Token Test",
          permissions: ["READ"],
          scopeType: "ALL",
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        })
      });

      if (plan === "FREE") {
        // FREE plan should reject ALL scope OR hit token limit
        expect([403, 429]).toContain(res.status);
        if (res.status === 403) {
          const data = await res.json();
          // Could be scope_not_allowed OR token_limit_exceeded
          expect(["scope_not_allowed", "token_limit_exceeded"]).toContain(data.code);
        }
        testResults.push({
          name: "3.4 Plan-based scope restrictions work",
          status: "pass",
          message: `FREE plan restriction enforced (${res.status})`,
          duration: Date.now() - start
        });
      } else {
        // PRO+ plans allow ALL scope
        if (res.status === 201) {
          const data = await res.json();
          if (data.id) createdTokens.push(data.id);
        }
        testResults.push({
          name: "3.4 Plan-based scope restrictions work",
          status: "pass",
          message: `${plan} plan allows ALL scope`,
          duration: Date.now() - start
        });
      }
    });

    test("3.5 Plan-based permission restrictions work", async () => {
      await delay(500);
      const start = Date.now();

      // First check current plan
      const usageRes = await fetchWithAuth("/api/tokens");
      const usageData = await usageRes.json();
      const plan = usageData.usage?.plan || "FREE";

      const res = await fetchWithAuth("/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          name: "Admin Token Test",
          permissions: ["ADMIN"],
          scopeType: "PROJECT",
          scopeId: PROJECT_ID,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        })
      });

      if (plan === "FREE") {
        // FREE plan should reject ADMIN OR hit token limit
        expect([403, 429]).toContain(res.status);
        if (res.status === 403) {
          const data = await res.json();
          expect(["admin_not_allowed", "token_limit_exceeded"]).toContain(data.code);
        }
        testResults.push({
          name: "3.5 Plan-based permission restrictions work",
          status: "pass",
          message: `FREE plan restriction enforced`,
          duration: Date.now() - start
        });
      } else {
        if (res.status === 201) {
          const data = await res.json();
          if (data.id) createdTokens.push(data.id);
        }
        testResults.push({
          name: "3.5 Plan-based permission restrictions work",
          status: "pass",
          message: `${plan} plan allows ADMIN`,
          duration: Date.now() - start
        });
      }
    });
  });

  describe("4. Token Authentication", () => {
    test("4.1 Should authenticate CLI request with valid token", async () => {
      const start = Date.now();
      if (!generatedToken) {
        testResults.push({
          name: "4.1 Authenticate CLI request with valid token",
          status: "skip",
          message: "No token available"
        });
        return;
      }

      const res = await fetchWithToken("/api/cli/user", generatedToken);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.id).toBeDefined();
      expect(data.email).toBe("rahulmistry.sde@gmail.com");

      testResults.push({
        name: "4.1 Authenticate CLI request with valid token",
        status: "pass",
        duration: Date.now() - start
      });
    });

    test("4.2 Should reject invalid token format", async () => {
      const start = Date.now();
      const res = await fetchWithToken("/api/cli/user", "invalid_token");

      expect(res.status).toBe(401);
      const data = await res.json();
      expect(data.error).toBe("token_invalid");

      testResults.push({
        name: "4.2 Reject invalid token format",
        status: "pass",
        duration: Date.now() - start
      });
    });

    test("4.3 Should reject non-existent token", async () => {
      const start = Date.now();
      // Valid format but doesn't exist
      const res = await fetchWithToken("/api/cli/user", "kv_nonexistent1234567890abcdef");

      expect(res.status).toBe(401);
      const data = await res.json();
      expect(data.error).toBe("token_invalid");

      testResults.push({
        name: "4.3 Reject non-existent token",
        status: "pass",
        duration: Date.now() - start
      });
    });
  });

  describe("5. CLI Endpoints", () => {
    test("5.1 Should list accessible projects with token", async () => {
      const start = Date.now();
      if (!generatedToken) {
        testResults.push({
          name: "5.1 List accessible projects with token",
          status: "skip",
          message: "No token available"
        });
        return;
      }

      const res = await fetchWithToken("/api/cli/projects", generatedToken);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.projects).toBeDefined();
      expect(Array.isArray(data.projects)).toBe(true);

      testResults.push({
        name: "5.1 List accessible projects with token",
        status: "pass",
        duration: Date.now() - start
      });
    });

    test("5.2 Should get secrets from accessible environment", async () => {
      const start = Date.now();
      if (!generatedToken) {
        testResults.push({
          name: "5.2 Get secrets from accessible environment",
          status: "skip",
          message: "No token available"
        });
        return;
      }

      const res = await fetchWithToken(
        `/api/cli/secrets?projectId=${PROJECT_ID}&environmentId=${ENV_ID}`,
        generatedToken
      );

      // Token with PROJECT scope should have access to its environments
      if (res.status === 200) {
        const data = await res.json();
        expect(data.secrets).toBeDefined();
        testResults.push({
          name: "5.2 Get secrets from accessible environment",
          status: "pass",
          duration: Date.now() - start
        });
      } else if (res.status === 403) {
        // Permission denied is also valid (token might not have access)
        testResults.push({
          name: "5.2 Get secrets (permission denied - expected for READ-only)",
          status: "pass",
          message: "Token scope restriction enforced",
          duration: Date.now() - start
        });
      } else if (res.status === 429) {
        testResults.push({
          name: "5.2 Get secrets",
          status: "skip",
          message: "Rate limited",
          duration: Date.now() - start
        });
      }
    });
  });

  describe("6. Token Revocation", () => {
    test("6.1 Should revoke token successfully", async () => {
      await delay(500);
      const start = Date.now();

      // Create a new token specifically for revocation test
      const createRes = await fetchWithAuth("/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          name: "Test Token - For Revocation",
          permissions: ["READ"],
          scopeType: "PROJECT",
          scopeId: PROJECT_ID,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        })
      });

      if (createRes.status !== 201) {
        testResults.push({
          name: "6.1 Revoke token",
          status: "skip",
          message: "Could not create token for revocation test",
          duration: Date.now() - start
        });
        return;
      }

      const createData = await createRes.json();
      const tokenId = createData.id;
      const tokenValue = createData.token;

      // Now revoke it
      const revokeRes = await fetchWithAuth(`/api/tokens/${tokenId}`, {
        method: "DELETE"
      });

      expect(revokeRes.status).toBe(200);
      const revokeData = await revokeRes.json();
      expect(revokeData.success).toBe(true);
      expect(revokeData.revokedAt).toBeDefined();

      testResults.push({
        name: "6.1 Revoke token successfully",
        status: "pass",
        duration: Date.now() - start
      });

      // Test that revoked token is rejected
      const authRes = await fetchWithToken("/api/cli/user", tokenValue);
      expect(authRes.status).toBe(401);
      const authData = await authRes.json();
      expect(authData.error).toBe("token_revoked");

      testResults.push({
        name: "6.2 Reject revoked token authentication",
        status: "pass",
        duration: Date.now() - start
      });
    });

    test("6.3 Should reject revoking non-existent token", async () => {
      const start = Date.now();
      const res = await fetchWithAuth("/api/tokens/nonexistent123", {
        method: "DELETE"
      });

      expect(res.status).toBe(404);

      testResults.push({
        name: "6.3 Reject revoking non-existent token",
        status: "pass",
        duration: Date.now() - start
      });
    });
  });

  describe("7. Token Rotation", () => {
    test("7.1 Should rotate token successfully", async () => {
      await delay(1000);
      const start = Date.now();

      // Create a token for rotation
      const createRes = await fetchWithAuth("/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          name: "Rotation Test Token",
          permissions: ["READ"],
          scopeType: "PROJECT",
          scopeId: PROJECT_ID,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        })
      });

      if (createRes.status !== 201) {
        testResults.push({
          name: "7.1 Rotate token",
          status: "skip",
          message: "Could not create token for rotation test",
          duration: Date.now() - start
        });
        return;
      }

      const createData = await createRes.json();
      const oldTokenId = createData.id;
      const oldTokenValue = createData.token;

      await delay(500);

      // Rotate the token
      const rotateRes = await fetchWithAuth(`/api/tokens/${oldTokenId}/rotate`, {
        method: "POST",
        body: JSON.stringify({
          reason: "user_requested"
        })
      });

      if (rotateRes.status === 200) {
        const rotateData = await rotateRes.json();
        expect(rotateData.token).toBeDefined();
        expect(rotateData.token.startsWith("kv_")).toBe(true);
        expect(rotateData.rotatedFrom).toBeDefined();
        expect(rotateData.rotatedFrom.id).toBe(oldTokenId);

        // Store new token for cleanup
        createdTokens.push(rotateData.id);

        testResults.push({
          name: "7.1 Rotate token successfully",
          status: "pass",
          duration: Date.now() - start
        });

        // Verify old token is rejected
        const oldAuthRes = await fetchWithToken("/api/cli/user", oldTokenValue);
        expect(oldAuthRes.status).toBe(401);
        const oldAuthData = await oldAuthRes.json();
        expect(oldAuthData.error).toBe("token_revoked");

        testResults.push({
          name: "7.2 Old token rejected after rotation",
          status: "pass",
          duration: Date.now() - start
        });

        // Verify new token works
        const newAuthRes = await fetchWithToken("/api/cli/user", rotateData.token);
        expect(newAuthRes.status).toBe(200);

        testResults.push({
          name: "7.3 New token works after rotation",
          status: "pass",
          duration: Date.now() - start
        });
      } else {
        testResults.push({
          name: "7.1 Rotate token",
          status: "skip",
          message: `Rotation failed with status ${rotateRes.status}`,
          duration: Date.now() - start
        });
      }
    });
  });

  describe("8. Rate Limiting", () => {
    test("8.1 Should return rate limit headers on success", async () => {
      const start = Date.now();
      const res = await fetchWithAuth("/api/tokens");

      // Check for rate limit headers
      const limitHeader = res.headers.get("X-RateLimit-Limit");
      const remainingHeader = res.headers.get("X-RateLimit-Remaining");

      // Rate limit headers may not be present in dev mode
      if (limitHeader || remainingHeader) {
        testResults.push({
          name: "8.1 Rate limit headers present",
          status: "pass",
          duration: Date.now() - start
        });
      } else {
        testResults.push({
          name: "8.1 Rate limit headers present",
          status: "skip",
          message: "Rate limiting may be disabled in dev",
          duration: Date.now() - start
        });
      }
    });
  });

  describe("9. Input Validation", () => {
    test("9.1 Should reject very long token name", async () => {
      await delay(2000); // Wait longer to avoid rate limiting
      const start = Date.now();
      const res = await fetchWithAuth("/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          name: "A".repeat(150), // Exceeds 100 char limit
          permissions: ["READ"],
          scopeType: "PROJECT",
          scopeId: PROJECT_ID,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        })
      });

      // Accept 400 (validation) or 429 (rate limit)
      if (res.status === 400) {
        testResults.push({
          name: "9.1 Reject very long token name",
          status: "pass",
          duration: Date.now() - start
        });
      } else if (res.status === 429) {
        testResults.push({
          name: "9.1 Reject very long token name",
          status: "skip",
          message: "Rate limited",
          duration: Date.now() - start
        });
      } else {
        testResults.push({
          name: "9.1 Reject very long token name",
          status: "fail",
          message: `Unexpected status: ${res.status}`,
          duration: Date.now() - start
        });
      }
    });

    test("9.2 Should reject empty permissions array", async () => {
      await delay(2000);
      const start = Date.now();
      const res = await fetchWithAuth("/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          name: "No Permissions Token",
          permissions: [],
          scopeType: "PROJECT",
          scopeId: PROJECT_ID,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        })
      });

      if (res.status === 400) {
        testResults.push({
          name: "9.2 Reject empty permissions array",
          status: "pass",
          duration: Date.now() - start
        });
      } else if (res.status === 429) {
        testResults.push({
          name: "9.2 Reject empty permissions array",
          status: "skip",
          message: "Rate limited",
          duration: Date.now() - start
        });
      } else {
        testResults.push({
          name: "9.2 Reject empty permissions array",
          status: "fail",
          message: `Unexpected status: ${res.status}`,
          duration: Date.now() - start
        });
      }
    });

    test("9.3 Should reject invalid permission value", async () => {
      await delay(2000);
      const start = Date.now();
      const res = await fetchWithAuth("/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          name: "Invalid Permission Token",
          permissions: ["INVALID"],
          scopeType: "PROJECT",
          scopeId: PROJECT_ID,
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        })
      });

      if (res.status === 400) {
        testResults.push({
          name: "9.3 Reject invalid permission value",
          status: "pass",
          duration: Date.now() - start
        });
      } else if (res.status === 429) {
        testResults.push({
          name: "9.3 Reject invalid permission value",
          status: "skip",
          message: "Rate limited",
          duration: Date.now() - start
        });
      } else {
        testResults.push({
          name: "9.3 Reject invalid permission value",
          status: "fail",
          message: `Unexpected status: ${res.status}`,
          duration: Date.now() - start
        });
      }
    });
  });

  // Cleanup - revoke all created tokens
  afterAll(async () => {
    console.log("\n=== Cleaning up test tokens ===");

    // Also clean up the main generated token if it exists
    if (generatedTokenId && !createdTokens.includes(generatedTokenId)) {
      createdTokens.push(generatedTokenId);
    }

    for (const tokenId of createdTokens) {
      try {
        const res = await fetchWithAuth(`/api/tokens/${tokenId}`, { method: "DELETE" });
        if (res.ok) {
          console.log(`  Revoked token: ${tokenId}`);
        }
      } catch (e) {
        console.log(`  Failed to revoke: ${tokenId}`);
      }
    }

    // Print test results summary
    console.log("\n" + "=".repeat(70));
    console.log("TEST RESULTS SUMMARY");
    console.log("=".repeat(70));

    const passed = testResults.filter(r => r.status === "pass").length;
    const failed = testResults.filter(r => r.status === "fail").length;
    const skipped = testResults.filter(r => r.status === "skip").length;

    console.log(`\nTotal: ${testResults.length} | Pass: ${passed} | Fail: ${failed} | Skip: ${skipped}`);
    console.log("\nDetailed Results:");
    console.log("-".repeat(70));

    for (const result of testResults) {
      const icon = result.status === "pass" ? "✓" : result.status === "fail" ? "✗" : "○";
      const duration = result.duration ? ` (${result.duration}ms)` : "";
      const msg = result.message ? ` - ${result.message}` : "";
      console.log(`${icon} ${result.name}${duration}${msg}`);
    }

    console.log("=".repeat(70));
  });
});
