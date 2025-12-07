/**
 * Vault Unlock Rate Limiting Constants
 *
 * Used across all vault unlock-related endpoints:
 * - Master password unlock
 * - Recovery key validation
 *
 * SECURITY: These values should be carefully considered.
 * - MAX_FAILED_ATTEMPTS: Too low = user friction, too high = brute-force risk
 * - LOCKOUT_DURATION_MS: Should be long enough to deter automated attacks
 */

/**
 * Maximum failed unlock attempts before account lockout.
 * After this many failures, the account is locked for LOCKOUT_DURATION_MS.
 */
export const MAX_FAILED_ATTEMPTS = 5;

/**
 * Lockout duration in milliseconds (5 minutes).
 * After lockout expires, the attempt counter resets and user gets fresh attempts.
 */
export const LOCKOUT_DURATION_MS = 5 * 60 * 1000;

/**
 * Lockout duration in seconds (for API responses).
 */
export const LOCKOUT_DURATION_SECONDS = Math.ceil(LOCKOUT_DURATION_MS / 1000);
