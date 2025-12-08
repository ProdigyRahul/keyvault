/**
 * Token Generation and Cryptographic Utilities
 *
 * This module provides two types of tokens:
 * 1. API Tokens - For CLI and programmatic access (kv_ prefix)
 * 2. Invite Tokens - For team member invitations
 *
 * Security notes:
 * - Tokens are generated using crypto.randomBytes (CSPRNG)
 * - API token hashes are stored using SHA-256, never plaintext
 * - Token verification uses constant-time comparison to prevent timing attacks
 */

import { createHash, randomBytes, timingSafeEqual } from "crypto";

/**
 * Generate a cryptographically secure random token
 * @param length - Number of random bytes (default: 32)
 * @returns Base64URL-encoded random string
 */
export function generateSecureToken(length: number = 32): string {
  return randomBytes(length)
    .toString("base64url")
    .replace(/[=]+$/, ""); // Remove padding
}

/**
 * Generate a new API token with prefix, hash ready for storage
 * @returns Object containing the full token (show once), prefix (for display), and hash (for storage)
 */
export function generateApiToken(): {
  token: string;
  prefix: string;
  hash: string;
} {
  const randomPart = generateSecureToken(32);
  const token = `kv_${randomPart}`;
  const prefix = token.slice(0, 8); // "kv_xxxxx"
  const hash = hashToken(token);

  return { token, prefix, hash };
}

/**
 * Hash a token using SHA-256 for secure storage
 * @param token - The full token string
 * @returns Hex-encoded SHA-256 hash
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Verify a token against a stored hash using constant-time comparison
 * Prevents timing attacks by always comparing the same number of bytes
 * @param token - The token to verify
 * @param storedHash - The stored SHA-256 hash (hex)
 * @returns true if token matches, false otherwise
 */
export function verifyTokenHash(token: string, storedHash: string): boolean {
  const inputHash = hashToken(token);

  // Convert to buffers for constant-time comparison
  const inputBuffer = Buffer.from(inputHash, "hex");
  const storedBuffer = Buffer.from(storedHash, "hex");

  // Ensure same length (SHA-256 is always 32 bytes / 64 hex chars)
  if (inputBuffer.length !== storedBuffer.length) {
    return false;
  }

  return timingSafeEqual(inputBuffer, storedBuffer);
}

/**
 * Validate token format without verifying against database
 * @param token - Token string to validate
 * @returns true if token has valid format
 */
export function isValidTokenFormat(token: string): boolean {
  // Must start with "kv_" and have sufficient length
  if (!token.startsWith("kv_") || token.length < 20) {
    return false;
  }

  // Check that the random part only contains base64url characters
  const randomPart = token.slice(3);
  return /^[A-Za-z0-9_-]+$/.test(randomPart);
}

/**
 * Extract the prefix from a token for logging purposes
 * Returns only the first 8 characters (safe for logging)
 * @param token - Full token string
 * @returns Token prefix (e.g., "kv_xxxxx")
 */
export function extractTokenPrefix(token: string): string {
  // Only return the prefix portion (first 8 chars)
  // This is safe to log without revealing the full token
  return token.slice(0, 8);
}

// ============================================================================
// Invite Token Generation (for team invitations)
// ============================================================================

/**
 * Generate a secure random token for invitations (32 bytes = 256 bits)
 * Uses crypto.randomBytes for cryptographically strong randomness
 *
 * @returns Base64URL-encoded token (URL-safe, no padding)
 */
export function generateInviteToken(): string {
  return randomBytes(32)
    .toString("base64url")
    .replace(/[=]+$/, ""); // Remove padding
}

/**
 * Generate a 6-digit invitation code (for hybrid invite approach)
 * Uses crypto.randomBytes for cryptographically secure randomness
 * Range: 100000-999999
 *
 * @returns 6-digit string (e.g., "123456")
 */
export function generateInviteCode(): string {
  const bytes = randomBytes(4);
  const num = bytes.readUInt32BE(0);
  // Map to range 100000-999999 (900000 possible values)
  const code = 100000 + (num % 900000);
  return code.toString();
}
