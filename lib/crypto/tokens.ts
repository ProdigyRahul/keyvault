/**
 * Secure Token Generation Utilities
 * Day 8-10: Team Collaboration & Invites
 */

/**
 * Generate a secure random token for invitations (32 bytes = 256 bits)
 * Uses crypto.getRandomValues for cryptographically strong randomness
 * 
 * @returns Base64URL-encoded token (URL-safe, no padding)
 */
export function generateInviteToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return arrayBufferToBase64URL(bytes.buffer);
}

/**
 * Generate a 6-digit invitation code (for hybrid invite approach)
 * Range: 100000-999999
 * 
 * @returns 6-digit string (e.g., "123456")
 */
export function generateInviteCode(): string {
  const code = Math.floor(100000 + Math.random() * 900000);
  return code.toString();
}

/**
 * Convert ArrayBuffer to Base64URL string (URL-safe, no padding)
 * Used for secure tokens in URLs
 * Works in both Node.js and browser environments
 */
function arrayBufferToBase64URL(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);

  // Use Buffer in Node.js, btoa in browser
  let base64: string;
  if (typeof Buffer !== 'undefined') {
    // Node.js environment
    base64 = Buffer.from(bytes).toString('base64');
  } else {
    // Browser environment
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    base64 = btoa(binary);
  }

  // Convert to Base64URL: Replace +/= with -_
  return base64
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}
