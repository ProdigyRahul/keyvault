/**
 * Project Vault Key Cryptography
 * Implements the 2-layer key hierarchy (NO ORG VAULT):
 * Master Password → Personal Vault Key → Project Vault Key → Secrets
 *
 * IMPORTANT: Organization vault is NOT used for projects.
 * Multi-user collaboration uses RSA key sharing (see lib/projects/key-sharing.ts).
 *
 * Why project-level keys?
 * - Security isolation per project
 * - Multi-user collaboration via UserProjectKey
 * - Zero-knowledge: Server never sees plaintext keys
 */

import {
  arrayBufferToBase64,
  base64ToArrayBuffer,
} from "@/lib/crypto/utils";

/**
 * Generate project vault key and wrap it with creator's personal vault key
 *
 * @param personalVaultKeyB64 - Base64 plaintext personal vault key from SessionStorage
 * @param userId - User ID (for AAD binding)
 * @param projectId - Project ID (for AAD binding)
 * @returns Wrapped project vault key, IV, and plaintext project vault key
 */
export async function generateProjectVaultKey(
  personalVaultKeyB64: string,
  userId: string,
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

  // 3. Import personal vault key
  const personalKey = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(personalVaultKeyB64),
    "AES-GCM",
    false,
    ["encrypt"]
  );

  // 4. Wrap project vault key with AAD binding
  const aad = enc.encode(`user:${userId}|project:${projectId}`);
  const wrappedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    personalKey,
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
 * @param wrappedProjectKey - Base64 wrapped project vault key from UserProjectKey
 * @param wrappedKeyIV - Base64 IV from UserProjectKey
 * @param personalVaultKeyB64 - Base64 plaintext personal vault key from SessionStorage
 * @param userId - User ID (for AAD verification)
 * @param projectId - Project ID (for AAD verification)
 * @returns Base64 plaintext project vault key
 */
export async function unwrapProjectVaultKey(
  wrappedProjectKey: string,
  wrappedKeyIV: string,
  personalVaultKeyB64: string,
  userId: string,
  projectId: string
): Promise<string> {
  const enc = new TextEncoder();

  console.log("[unwrapProjectVaultKey] Starting unwrap:", {
    userId,
    projectId,
    wrappedKeyLength: wrappedProjectKey?.length,
    ivLength: wrappedKeyIV?.length,
    personalKeyLength: personalVaultKeyB64?.length,
  });

  try {
    const personalKey = await crypto.subtle.importKey(
      "raw",
      base64ToArrayBuffer(personalVaultKeyB64),
      "AES-GCM",
      false,
      ["decrypt"]
    );

    console.log("[unwrapProjectVaultKey] Personal key imported successfully");

    const aad = enc.encode(`user:${userId}|project:${projectId}`);

    console.log("[unwrapProjectVaultKey] Attempting decryption with AAD:", {
      aadString: `user:${userId}|project:${projectId}`,
      aadLength: aad.length,
    });

    const unwrappedBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: base64ToArrayBuffer(wrappedKeyIV),
        additionalData: aad,
      },
      personalKey,
      base64ToArrayBuffer(wrappedProjectKey)
    );

    const result = arrayBufferToBase64(unwrappedBuffer);
    console.log("[unwrapProjectVaultKey] Decryption successful, result length:", result.length);

    return result;
  } catch (error) {
    console.error("[unwrapProjectVaultKey] Decryption failed:", error);
    console.error("[unwrapProjectVaultKey] Error details:", {
      errorName: error instanceof Error ? error.name : typeof error,
      errorMessage: error instanceof Error ? error.message : String(error),
      userId,
      projectId,
    });
    throw new Error(
      `Failed to unwrap project vault key: ${error instanceof Error ? error.message : "Invalid personal vault key or tampered data"}`
    );
  }
}


/**
 * Unwrap user project vault key (for shared members)
 * Used when a project key has been shared via RSA and re-wrapped with personal vault key
 *
 * @param wrappedProjectKey - Base64 wrapped project vault key from UserProjectKey
 * @param wrappedKeyIV - Base64 IV from UserProjectKey
 * @param personalVaultKey - Base64 plaintext personal vault key from SessionStorage
 * @param userId - User ID (for AAD verification)
 * @param projectId - Project ID (for AAD verification)
 * @returns Base64 plaintext project vault key
 */
export async function unwrapUserProjectKey(
  wrappedProjectKey: string,
  wrappedKeyIV: string,
  personalVaultKey: string,
  userId: string,
  projectId: string
): Promise<string> {
  const enc = new TextEncoder();

  const personalKey = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(personalVaultKey),
    "AES-GCM",
    false,
    ["decrypt"]
  );

  const aad = enc.encode(`user:${userId}|project:${projectId}`);

  try {
    const unwrappedBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: base64ToArrayBuffer(wrappedKeyIV),
        additionalData: aad,
      },
      personalKey,
      base64ToArrayBuffer(wrappedProjectKey)
    );

    return arrayBufferToBase64(unwrappedBuffer);
  } catch (error) {
    throw new Error(
      "Failed to unwrap user project key: Invalid personal vault key or tampered data"
    );
  }
}
