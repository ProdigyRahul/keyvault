/**
 * Project Vault Key Cryptography
 * Implements the third layer of the 3-layer key hierarchy:
 * Master Password → Personal Vault Key → Organization Vault Key → Project Vault Key → Secrets
 *
 * Why project-level keys?
 * - Security isolation: Compromising one project doesn't expose all org secrets
 * - Granular access control: Future feature - grant access per project
 * - Key rotation: Can rotate project key without re-encrypting all org secrets
 */

import {
  arrayBufferToBase64,
  base64ToArrayBuffer,
} from "@/lib/crypto/utils";

/**
 * Generate project vault key and wrap it with org vault key
 *
 * @param orgVaultKey - Base64 plaintext org vault key from SessionStorage
 * @param orgId - Organization ID (for AAD binding)
 * @param projectId - Project ID (for AAD binding)
 * @returns Wrapped project vault key, IV, and plaintext project vault key
 */
export async function generateProjectVaultKey(
  orgVaultKey: string,
  orgId: string,
  projectId: string
): Promise<{
  projectVaultKey: string; // Base64 plaintext (for encrypting secrets immediately)
  wrappedProjectVaultKey: string; // Base64 wrapped (store in DB)
  wrappedProjectVaultKeyIV: string; // Base64 IV (store in DB)
}> {
  const enc = new TextEncoder();

  // 1. Generate random 256-bit project vault key
  const projectVaultKeyBuffer = crypto.getRandomValues(new Uint8Array(32));

  // 2. Generate IV for wrapping
  const iv = crypto.getRandomValues(new Uint8Array(12));

  // 3. Import org vault key
  const orgKey = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(orgVaultKey),
    "AES-GCM",
    false,
    ["encrypt"]
  );

  // 4. Wrap project vault key with AAD binding
  const aad = enc.encode(`org:${orgId}:project:${projectId}:projectVaultKey`);
  const wrappedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    orgKey,
    projectVaultKeyBuffer
  );

  return {
    projectVaultKey: arrayBufferToBase64(projectVaultKeyBuffer.buffer),
    wrappedProjectVaultKey: arrayBufferToBase64(wrappedBuffer),
    wrappedProjectVaultKeyIV: arrayBufferToBase64(iv.buffer),
  };
}

/**
 * Unwrap project vault key (used when accessing project secrets)
 *
 * @param wrappedProjectVaultKey - Base64 wrapped project vault key from DB
 * @param wrappedProjectVaultKeyIV - Base64 IV from DB
 * @param orgVaultKey - Base64 plaintext org vault key from SessionStorage
 * @param orgId - Organization ID (for AAD verification)
 * @param projectId - Project ID (for AAD verification)
 * @returns Base64 plaintext project vault key
 */
export async function unwrapProjectVaultKey(
  wrappedProjectVaultKey: string,
  wrappedProjectVaultKeyIV: string,
  orgVaultKey: string,
  orgId: string,
  projectId: string
): Promise<string> {
  const enc = new TextEncoder();

  const orgKey = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(orgVaultKey),
    "AES-GCM",
    false,
    ["decrypt"]
  );

  const aad = enc.encode(`org:${orgId}:project:${projectId}:projectVaultKey`);

  try {
    const unwrappedBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: base64ToArrayBuffer(wrappedProjectVaultKeyIV),
        additionalData: aad,
      },
      orgKey,
      base64ToArrayBuffer(wrappedProjectVaultKey)
    );

    return arrayBufferToBase64(unwrappedBuffer);
  } catch (error) {
    throw new Error(
      "Failed to unwrap project vault key: Invalid org vault key or tampered data"
    );
  }
}
