/**
 * Simple In-Memory Rate Limiter
 * Day 8-10: Team Collaboration & Invites
 * 
 * For production: Consider Redis-based rate limiting (Upstash, Vercel KV)
 * For MVP: In-memory Map with periodic cleanup
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

/**
 * Check if request is within rate limit
 * 
 * @param key - Unique identifier (e.g., "invite:userId", "code-lookup:ip:192.168.1.1")
 * @param maxRequests - Maximum requests allowed
 * @param windowSeconds - Time window in seconds
 * @returns true if request is allowed, false if rate limit exceeded
 */
export async function checkRateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<boolean> {
  const now = Date.now();
  const entry = rateLimitStore.get(key);

  // No entry or window expired: allow and create new entry
  if (!entry || now > entry.resetAt) {
    rateLimitStore.set(key, {
      count: 1,
      resetAt: now + windowSeconds * 1000,
    });
    return true;
  }

  // Within window: check count
  if (entry.count < maxRequests) {
    entry.count++;
    return true;
  }

  // Rate limit exceeded
  return false;
}

/**
 * Cleanup expired entries (run periodically to prevent memory leak)
 * Call this from a cron job or middleware
 */
export function cleanupExpiredRateLimits() {
  const now = Date.now();
  for (const [key, entry] of rateLimitStore.entries()) {
    if (now > entry.resetAt) {
      rateLimitStore.delete(key);
    }
  }
}

// Periodic cleanup every 5 minutes
if (typeof setInterval !== 'undefined') {
  setInterval(cleanupExpiredRateLimits, 5 * 60 * 1000);
}
