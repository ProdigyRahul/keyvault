/**
 * Redis-based Rate Limiter using Upstash
 *
 * Production-ready rate limiting that works across serverless instances.
 * Falls back to in-memory if Redis is not configured (for local development).
 */

import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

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
