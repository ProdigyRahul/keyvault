/**
 * API Token Authentication Middleware
 *
 * Authenticates API requests using Bearer tokens.
 * Tokens are validated against SHA-256 hashes stored in the database.
 */

import { NextRequest } from "next/server";
import prisma from "@/lib/db";
import { hashToken, isValidTokenFormat, extractTokenPrefix } from "@/lib/crypto/tokens";
import { logTokenFailedAuth, extractRequestMetadata } from "@/lib/audit";
import type { ApiToken, User, TokenSource } from "@/lib/generated/prisma";

// Type definitions
export interface TokenAuthResult {
  user: User;
  token: ApiToken;
}

export interface TokenAuthError {
  error: "token_invalid" | "token_expired" | "token_revoked" | "token_missing";
  message: string;
}

/**
 * Extract client IP from request headers
 * Handles Vercel, Cloudflare, and standard proxies
 */
export function getClientIp(request: NextRequest): string | undefined {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    request.headers.get("cf-connecting-ip") ||
    undefined
  );
}

/**
 * Detect source from User-Agent header
 */
export function detectSource(userAgent: string | null): TokenSource {
  if (!userAgent) return "API";
  if (userAgent.includes("keyvault-cli")) return "CLI";
  if (userAgent.includes("github-actions") || userAgent.includes("gitlab-ci")) {
    return "INTEGRATION";
  }
  return "API";
}

/**
 * Authenticate API token from Authorization header
 *
 * @param request - NextRequest object
 * @returns TokenAuthResult on success, TokenAuthError on failure, null if no token provided
 */
export async function authenticateToken(
  request: NextRequest
): Promise<TokenAuthResult | TokenAuthError | null> {
  const authHeader = request.headers.get("Authorization");

  // Check for Bearer token format
  if (!authHeader?.startsWith("Bearer ")) {
    return null; // No token provided (might use session auth instead)
  }

  const rawToken = authHeader.slice(7); // Remove "Bearer "

  // Validate token format before DB query
  if (!isValidTokenFormat(rawToken)) {
    // Log failed auth attempt (non-blocking)
    const tokenPrefix = extractTokenPrefix(rawToken);
    const metadata = extractRequestMetadata(request);
    logTokenFailedAuth({
      tokenPrefix,
      failureReason: "invalid_format",
      ipAddress: metadata.ipAddress,
      userAgent: metadata.userAgent,
    }).catch(() => {}); // Ignore errors - logging is best-effort
    return { error: "token_invalid", message: "Invalid token format" };
  }

  // Hash the token for lookup
  const tokenHash = hashToken(rawToken);

  // Find token by hash (indexed query)
  const apiToken = await prisma.apiToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  // Token not found
  if (!apiToken) {
    // Log failed auth attempt
    const tokenPrefix = extractTokenPrefix(rawToken);
    const metadata = extractRequestMetadata(request);
    logTokenFailedAuth({
      tokenPrefix,
      failureReason: "token_not_found",
      ipAddress: metadata.ipAddress,
      userAgent: metadata.userAgent,
    }).catch(() => {});
    return { error: "token_invalid", message: "Invalid API token" };
  }

  // Check if revoked (soft-deleted)
  if (apiToken.revokedAt) {
    // Log failed auth attempt for revoked token
    const metadata = extractRequestMetadata(request);
    logTokenFailedAuth({
      tokenPrefix: apiToken.tokenPrefix,
      failureReason: "token_revoked",
      ipAddress: metadata.ipAddress,
      userAgent: metadata.userAgent,
    }).catch(() => {});
    return {
      error: "token_revoked",
      message: "This token has been revoked. Create a new token at https://keyvault.space/dashboard/settings/tokens"
    };
  }

  // Check expiration
  if (apiToken.expiresAt && apiToken.expiresAt < new Date()) {
    // Log failed auth attempt for expired token
    const metadata = extractRequestMetadata(request);
    logTokenFailedAuth({
      tokenPrefix: apiToken.tokenPrefix,
      failureReason: "token_expired",
      ipAddress: metadata.ipAddress,
      userAgent: metadata.userAgent,
    }).catch(() => {});
    return { error: "token_expired", message: "This token has expired" };
  }

  // Extract metadata from request
  const clientIp = getClientIp(request);
  const userAgent = request.headers.get("user-agent");
  const source = detectSource(userAgent);

  // Update usage stats (non-blocking for performance)
  prisma.apiToken
    .update({
      where: { id: apiToken.id },
      data: {
        lastUsedAt: new Date(),
        lastUsedIp: clientIp || null,
        lastUsedUserAgent: userAgent?.slice(0, 500) || null, // Truncate long UAs
        lastUsedSource: source,
        usageCount: { increment: 1 },
      },
    })
    .catch((err) => console.error("Failed to update token usage:", err));

  return { user: apiToken.user, token: apiToken };
}

/**
 * Check if authentication result is an error
 */
export function isTokenAuthError(
  result: TokenAuthResult | TokenAuthError | null
): result is TokenAuthError {
  return result !== null && "error" in result;
}

/**
 * Check if authentication result is successful
 */
export function isTokenAuthSuccess(
  result: TokenAuthResult | TokenAuthError | null
): result is TokenAuthResult {
  return result !== null && "user" in result && "token" in result;
}
