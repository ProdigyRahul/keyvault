/**
 * Secret Value Generator Utilities
 * Cryptographically secure random value generation using Web Crypto API
 */

// ============================================================================
// Types
// ============================================================================

export type ValueType = "random" | "symmetric-key";
export type OutputFormat = "base62" | "hex" | "base64" | "base64url";
export type SymmetricKeySize = 128 | 192 | 256;

export interface GeneratedValue {
  value: string;
  entropyBits: number;
}

export interface StrengthInfo {
  label: "Weak" | "Good" | "Strong" | "Excellent";
  color: string;
}

// ============================================================================
// Character Sets
// ============================================================================

const BASE62_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

// ============================================================================
// Core Generation Functions
// ============================================================================

/**
 * Generate cryptographically secure random bytes
 */
function generateRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

/**
 * Generate random string from character set using rejection sampling
 * to avoid modulo bias
 */
function generateFromCharset(charset: string, length: number): string {
  const charsetLength = charset.length;
  // Calculate the largest multiple of charset length that fits in a byte
  const maxValid = Math.floor(256 / charsetLength) * charsetLength;
  const result: string[] = [];

  while (result.length < length) {
    // Generate more bytes than needed to reduce iterations
    const bytesNeeded = Math.max(length - result.length, 32);
    const bytes = generateRandomBytes(bytesNeeded);

    for (let i = 0; i < bytes.length && result.length < length; i++) {
      // Reject bytes outside the valid range to avoid modulo bias
      if (bytes[i] < maxValid) {
        result.push(charset[bytes[i] % charsetLength]);
      }
    }
  }

  return result.join("");
}

/**
 * Encode bytes as hexadecimal string
 */
function encodeHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Encode bytes as Base64 string
 * Works in both Node.js and browser environments
 */
function encodeBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Encode bytes as Base64URL string (URL-safe, no padding)
 */
function encodeBase64URL(bytes: Uint8Array): string {
  return encodeBase64(bytes)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");
}

// ============================================================================
// Public API
// ============================================================================

/**
 * Generate a random value with the specified format and length
 */
export function generateRandomValue(
  length: number,
  format: OutputFormat
): GeneratedValue {
  // Validate length
  const clampedLength = Math.max(1, Math.min(256, length));

  let value: string;

  switch (format) {
    case "base62":
      value = generateFromCharset(BASE62_ALPHABET, clampedLength);
      break;

    case "hex":
      // For hex, we need ceil(length/2) bytes to produce 'length' hex chars
      const hexBytesNeeded = Math.ceil(clampedLength / 2);
      const hexBytes = generateRandomBytes(hexBytesNeeded);
      value = encodeHex(hexBytes).slice(0, clampedLength);
      break;

    case "base64":
      // For base64, we need ceil(length * 3/4) bytes
      const b64BytesNeeded = Math.ceil((clampedLength * 3) / 4);
      const b64Bytes = generateRandomBytes(b64BytesNeeded);
      value = encodeBase64(b64Bytes).slice(0, clampedLength);
      break;

    case "base64url":
      // For base64url, we need ceil(length * 3/4) bytes
      const b64urlBytesNeeded = Math.ceil((clampedLength * 3) / 4);
      const b64urlBytes = generateRandomBytes(b64urlBytesNeeded);
      value = encodeBase64URL(b64urlBytes).slice(0, clampedLength);
      break;

    default:
      throw new Error(`Unknown format: ${format}`);
  }

  return {
    value,
    entropyBits: calculateEntropy(clampedLength, format),
  };
}

/**
 * Generate a symmetric key (AES) with the specified size
 */
export function generateSymmetricKey(
  keySize: SymmetricKeySize,
  format: OutputFormat
): GeneratedValue {
  const byteLength = keySize / 8; // 128 -> 16, 192 -> 24, 256 -> 32 bytes
  const bytes = generateRandomBytes(byteLength);

  let value: string;

  switch (format) {
    case "hex":
      value = encodeHex(bytes);
      break;
    case "base64":
      value = encodeBase64(bytes);
      break;
    case "base64url":
      value = encodeBase64URL(bytes);
      break;
    case "base62":
      // Not ideal for symmetric keys, but support it anyway
      value = generateFromCharset(BASE62_ALPHABET, Math.ceil(byteLength * 1.4));
      break;
    default:
      value = encodeBase64(bytes);
  }

  return {
    value,
    entropyBits: keySize,
  };
}

/**
 * Calculate entropy bits for a given format and length
 */
export function calculateEntropy(length: number, format: OutputFormat): number {
  const bitsPerChar: Record<OutputFormat, number> = {
    base62: Math.log2(62), // ~5.95 bits/char
    hex: 4, // exactly 4 bits/char
    base64: 6, // exactly 6 bits/char
    base64url: 6, // exactly 6 bits/char
  };

  return Math.floor(bitsPerChar[format] * length);
}

/**
 * Get strength label based on entropy bits
 */
export function getStrengthLabel(entropyBits: number): StrengthInfo {
  if (entropyBits < 64) {
    return { label: "Weak", color: "text-red-500" };
  } else if (entropyBits < 128) {
    return { label: "Good", color: "text-orange-500" };
  } else if (entropyBits < 192) {
    return { label: "Strong", color: "text-green-500" };
  } else {
    return { label: "Excellent", color: "text-emerald-500" };
  }
}

// ============================================================================
// Constants for UI
// ============================================================================

export const VALUE_TYPE_OPTIONS = [
  {
    value: "random" as const,
    label: "Random",
    description: "Random string value",
  },
  {
    value: "symmetric-key" as const,
    label: "Symmetric Key",
    description: "AES encryption key",
  },
];

export const FORMAT_OPTIONS = [
  { value: "base62" as const, label: "Aa1", description: "Alphanumeric (A-Za-z0-9)" },
  { value: "hex" as const, label: "Hex", description: "Hexadecimal (0-9a-f)" },
  { value: "base64" as const, label: "B64", description: "Base64" },
  { value: "base64url" as const, label: "B64U", description: "Base64 URL-safe" },
];

export const KEY_SIZE_OPTIONS = [
  { value: 128 as const, label: "AES-128", description: "128-bit (16 bytes)" },
  { value: 192 as const, label: "AES-192", description: "192-bit (24 bytes)" },
  { value: 256 as const, label: "AES-256", description: "256-bit (32 bytes)" },
];

export const LENGTH_PRESETS = [16, 32, 64, 128] as const;
export const DEFAULT_LENGTH = 32;
export const DEFAULT_FORMAT: OutputFormat = "base62";
export const DEFAULT_KEY_SIZE: SymmetricKeySize = 256;
