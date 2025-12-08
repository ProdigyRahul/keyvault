/**
 * Redis-based Rate Limiter using Upstash
 *
 * Production-ready rate limiting that works across serverless instances.
 * Falls back to in-memory if Redis is not configured (for local development).
 */

import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";
import { NextResponse } from "next/server";
import type { PlanType } from "@/lib/generated/prisma";
import prisma from "@/lib/db";

// Lazy initialization of Redis client
let redis: Redis | null = null;

function getRedis(): Redis | null {
  if (redis) return redis;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    // Return null to trigger fallback to in-memory
    return null;
  }

  redis = new Redis({ url, token });
  return redis;
}

// Cache for rate limiters (one per unique window configuration)
const rateLimiters = new Map<string, Ratelimit>();

function getRateLimiter(maxRequests: number, windowSeconds: number): Ratelimit | null {
  const redisClient = getRedis();
  if (!redisClient) return null;

  const key = `${maxRequests}:${windowSeconds}`;
  let limiter = rateLimiters.get(key);

  if (!limiter) {
    limiter = new Ratelimit({
      redis: redisClient,
      limiter: Ratelimit.slidingWindow(maxRequests, `${windowSeconds} s`),
      analytics: true,
      prefix: "keyvault:ratelimit",
    });
    rateLimiters.set(key, limiter);
  }

  return limiter;
}

// In-memory fallback for development (when Redis is not configured)
interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const inMemoryStore = new Map<string, RateLimitEntry>();

async function checkInMemoryRateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<boolean> {
  const now = Date.now();
  const entry = inMemoryStore.get(key);

  if (!entry || now > entry.resetAt) {
    inMemoryStore.set(key, {
      count: 1,
      resetAt: now + windowSeconds * 1000,
    });
    return true;
  }

  if (entry.count < maxRequests) {
    entry.count++;
    return true;
  }

  return false;
}

/**
 * Check if request is within rate limit
 *
 * Uses Redis (Upstash) in production for distributed rate limiting.
 * Falls back to in-memory for local development.
 *
 * @param key - Unique identifier (e.g., "invite:userId", "verify-email:email@example.com")
 * @param maxRequests - Maximum requests allowed in the window
 * @param windowSeconds - Time window in seconds
 * @returns true if request is allowed, false if rate limit exceeded
 */
export async function checkRateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<boolean> {
  const limiter = getRateLimiter(maxRequests, windowSeconds);

  if (!limiter) {
    // Fallback to in-memory rate limiting (for local dev without Redis)
    return checkInMemoryRateLimit(key, maxRequests, windowSeconds);
  }

  try {
    const { success } = await limiter.limit(key);
    return success;
  } catch (error) {
    // If Redis fails, allow the request but log the error
    console.error("Rate limit check failed, allowing request:", error);
    return true;
  }
}

/**
 * Get remaining requests for a key (useful for headers)
 */
export async function getRateLimitInfo(
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<{ remaining: number; reset: number } | null> {
  const limiter = getRateLimiter(maxRequests, windowSeconds);

  if (!limiter) {
    return null;
  }

  try {
    const result = await limiter.getRemaining(key);
    return {
      remaining: result.remaining,
      reset: result.reset,
    };
  } catch {
    return null;
  }
}

// Cleanup in-memory entries periodically (for development mode)
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of inMemoryStore.entries()) {
      if (now > entry.resetAt) {
        inMemoryStore.delete(key);
      }
    }
  }, 5 * 60 * 1000);
}

// ============================================================================
// API Token Rate Limiting (Plan-Based)
// ============================================================================

/**
 * Rate limit operations for API tokens
 */
export type RateLimitOperation =
  | "token_auth"
  | "secret_pull"
  | "secret_push"
  | "token_creation";

/**
 * Plan-based rate limit configuration for API token operations
 */
const RATE_LIMITS: Record<
  PlanType,
  Record<RateLimitOperation, { maxRequests: number; windowSeconds: number }>
> = {
  FREE: {
    token_auth: { maxRequests: 100, windowSeconds: 60 },
    secret_pull: { maxRequests: 60, windowSeconds: 60 },
    secret_push: { maxRequests: 30, windowSeconds: 60 },
    token_creation: { maxRequests: 5, windowSeconds: 3600 },
  },
  PRO: {
    token_auth: { maxRequests: 500, windowSeconds: 60 },
    secret_pull: { maxRequests: 300, windowSeconds: 60 },
    secret_push: { maxRequests: 150, windowSeconds: 60 },
    token_creation: { maxRequests: 20, windowSeconds: 3600 },
  },
  TEAM: {
    token_auth: { maxRequests: 1000, windowSeconds: 60 },
    secret_pull: { maxRequests: 600, windowSeconds: 60 },
    secret_push: { maxRequests: 300, windowSeconds: 60 },
    token_creation: { maxRequests: 50, windowSeconds: 3600 },
  },
  TEAM_PLUS: {
    token_auth: { maxRequests: 2000, windowSeconds: 60 },
    secret_pull: { maxRequests: 1200, windowSeconds: 60 },
    secret_push: { maxRequests: 600, windowSeconds: 60 },
    token_creation: { maxRequests: 100, windowSeconds: 3600 },
  },
  ENTERPRISE: {
    token_auth: { maxRequests: 5000, windowSeconds: 60 },
    secret_pull: { maxRequests: 3000, windowSeconds: 60 },
    secret_push: { maxRequests: 1500, windowSeconds: 60 },
    token_creation: { maxRequests: 500, windowSeconds: 3600 },
  },
};

/**
 * Get rate limit configuration for a specific user and operation
 *
 * Queries the user's current plan from the database and returns the appropriate rate limits.
 *
 * @param userId - User ID to query plan for
 * @param operation - The rate limit operation type
 * @returns Rate limit configuration with maxRequests and windowSeconds
 */
export async function getRateLimitForUser(
  userId: string,
  operation: RateLimitOperation
): Promise<{ maxRequests: number; windowSeconds: number }> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { currentPlan: true },
    });

    const planType = user?.currentPlan || "FREE";
    return RATE_LIMITS[planType][operation];
  } catch (error) {
    // On error, fallback to FREE tier limits
    console.error("Failed to fetch user plan for rate limiting:", error);
    return RATE_LIMITS.FREE[operation];
  }
}

/**
 * Result of a rate limit check with headers
 */
export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
  headers: Record<string, string>;
}

/**
 * Apply rate limiting for an API operation
 *
 * Uses Redis-based rate limiting with plan-specific limits. Returns a result
 * object that includes rate limit headers.
 *
 * @param identifier - Unique identifier for rate limiting (e.g., "token:abc123" or "user:userId")
 * @param operation - The operation being rate limited
 * @param userPlan - Optional user plan (if not provided, will use FREE tier limits)
 * @returns Rate limit result with success status and headers
 */
export async function applyRateLimit(
  identifier: string,
  operation: RateLimitOperation,
  userPlan?: PlanType
): Promise<RateLimitResult> {
  const plan = userPlan || "FREE";
  const config = RATE_LIMITS[plan][operation];
  const limiter = getRateLimiter(config.maxRequests, config.windowSeconds);

  // Construct the key with operation prefix for isolation
  const key = `${operation}:${identifier}`;

  if (!limiter) {
    // Fallback to in-memory rate limiting
    const success = await checkInMemoryRateLimit(
      key,
      config.maxRequests,
      config.windowSeconds
    );

    const entry = inMemoryStore.get(key);
    const remaining = entry
      ? Math.max(0, config.maxRequests - entry.count)
      : config.maxRequests;
    const reset = entry?.resetAt || Date.now() + config.windowSeconds * 1000;

    return {
      success,
      limit: config.maxRequests,
      remaining,
      reset: Math.floor(reset / 1000),
      headers: {
        "X-RateLimit-Limit": config.maxRequests.toString(),
        "X-RateLimit-Remaining": remaining.toString(),
        "X-RateLimit-Reset": Math.floor(reset / 1000).toString(),
      },
    };
  }

  try {
    const result = await limiter.limit(key);

    return {
      success: result.success,
      limit: result.limit,
      remaining: result.remaining,
      reset: result.reset,
      headers: {
        "X-RateLimit-Limit": result.limit.toString(),
        "X-RateLimit-Remaining": result.remaining.toString(),
        "X-RateLimit-Reset": result.reset.toString(),
      },
    };
  } catch (error) {
    // If Redis fails, allow the request but log the error
    console.error("Rate limit check failed, allowing request:", error);
    return {
      success: true,
      limit: config.maxRequests,
      remaining: config.maxRequests,
      reset: Math.floor(Date.now() / 1000) + config.windowSeconds,
      headers: {
        "X-RateLimit-Limit": config.maxRequests.toString(),
        "X-RateLimit-Remaining": config.maxRequests.toString(),
        "X-RateLimit-Reset": (
          Math.floor(Date.now() / 1000) + config.windowSeconds
        ).toString(),
      },
    };
  }
}

/**
 * Create Headers object from rate limit result
 *
 * Sets standard rate limit headers: X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset
 *
 * @param result - Rate limit result from applyRateLimit
 * @returns Headers object with rate limit headers
 */
export function createRateLimitHeaders(result: RateLimitResult): Headers {
  const headers = new Headers();
  headers.set("X-RateLimit-Limit", result.headers["X-RateLimit-Limit"]);
  headers.set(
    "X-RateLimit-Remaining",
    result.headers["X-RateLimit-Remaining"]
  );
  headers.set("X-RateLimit-Reset", result.headers["X-RateLimit-Reset"]);
  return headers;
}

/**
 * Create a 429 Too Many Requests response with rate limit headers
 *
 * @param result - Rate limit result from applyRateLimit
 * @returns NextResponse with 429 status and rate limit headers
 */
export function createRateLimitExceededResponse(
  result: RateLimitResult
): NextResponse {
  const retryAfter = Math.max(0, result.reset - Math.floor(Date.now() / 1000));

  return NextResponse.json(
    {
      error: "Rate limit exceeded",
      message: `Too many requests. Please try again in ${retryAfter} seconds.`,
      limit: result.limit,
      remaining: result.remaining,
      reset: result.reset,
    },
    {
      status: 429,
      headers: {
        ...result.headers,
        "Retry-After": retryAfter.toString(),
      },
    }
  );
}
