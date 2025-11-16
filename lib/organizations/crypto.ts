/**
 * Organization Vault Key Cryptography
 * Implements the second layer of the 3-layer key hierarchy:
 * Master Password → Personal Vault Key → Organization Vault Key → Project Vault Key → Secrets
 */

import {
  arrayBufferToBase64,
  base64ToArrayBuffer,
} from "@/lib/crypto/utils";

/**
 * Generate organization vault key and wrap it with user's personal vault key
 *
 * @param personalVaultKey - Base64 unwrapped personal vault key from SessionStorage
 * @param userId - Current user ID (for AAD binding)
 * @returns Wrapped org vault key, IV, and plaintext org vault key (for immediate use)
 */
export async function generateOrgVaultKey(
  personalVaultKey: string,
  userId: string
): Promise<{
  orgVaultKey: string; // Base64 plaintext (store in SessionStorage)
  wrappedOrgVaultKey: string; // Base64 wrapped (store in DB)
  wrappedOrgVaultKeyIV: string; // Base64 IV (store in DB)
}> {
  const enc = new TextEncoder();

  // 1. Generate random 256-bit org vault key
  const orgVaultKeyBuffer = crypto.getRandomValues(new Uint8Array(32));

  // 2. Generate IV for wrapping
  const iv = crypto.getRandomValues(new Uint8Array(12));

  // 3. Import personal vault key
  const personalKey = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(personalVaultKey),
    "AES-GCM",
    false,
    ["encrypt"]
  );

  // 4. Wrap org vault key with AAD binding
  const aad = enc.encode(`user:${userId}:orgVaultKey`);
  const wrappedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    personalKey,
    orgVaultKeyBuffer
  );

  return {
    orgVaultKey: arrayBufferToBase64(orgVaultKeyBuffer.buffer),
    wrappedOrgVaultKey: arrayBufferToBase64(wrappedBuffer),
    wrappedOrgVaultKeyIV: arrayBufferToBase64(iv.buffer),
  };
}

/**
 * Unwrap organization vault key (used when switching organizations)
 *
 * @param wrappedOrgVaultKey - Base64 wrapped org vault key from DB
 * @param wrappedOrgVaultKeyIV - Base64 IV from DB
 * @param personalVaultKey - Base64 personal vault key from SessionStorage
 * @param userId - Current user ID (for AAD binding)
 * @returns Base64 plaintext org vault key
 */
export async function unwrapOrgVaultKey(
  wrappedOrgVaultKey: string,
  wrappedOrgVaultKeyIV: string,
  personalVaultKey: string,
  userId: string
): Promise<string> {
  const enc = new TextEncoder();

  const personalKey = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(personalVaultKey),
    "AES-GCM",
    false,
    ["decrypt"]
  );

  const aad = enc.encode(`user:${userId}:orgVaultKey`);

  try {
    const unwrappedBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: base64ToArrayBuffer(wrappedOrgVaultKeyIV),
        additionalData: aad,
      },
      personalKey,
      base64ToArrayBuffer(wrappedOrgVaultKey)
    );

    return arrayBufferToBase64(unwrappedBuffer);
  } catch (error) {
    throw new Error(
      "Failed to unwrap organization vault key: Invalid personal vault key or tampered data"
    );
  }
}
