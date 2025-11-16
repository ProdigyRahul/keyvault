/**
 * Secret Encryption & Decryption
 * Implements the final layer: encrypting actual secret values with project vault key
 *
 * Security Features:
 * - AES-256-GCM encryption
 * - AAD binding prevents moving secrets to different org/project/env
 * - Unique IV per secret
 * - Max 10KB secret value size
 */

import {
  arrayBufferToBase64,
  base64ToArrayBuffer,
} from "@/lib/crypto/utils";

export interface SecretMetadata {
  orgId: string;
  projectId: string;
  envId: string;
  secretId: string;
}

/**
 * Encrypt secret value with project vault key + AAD binding
 *
 * @param secretValue - Plaintext secret value (max 10KB)
 * @param projectVaultKey - Base64 plaintext project vault key
 * @param metadata - Org/project/env/secret IDs for AAD binding
 * @returns Encrypted value and IV (both base64)
 */
export async function encryptSecret(
  secretValue: string,
  projectVaultKey: string,
  metadata: SecretMetadata
): Promise<{
  encryptedValue: string; // Base64
  encryptedValueIV: string; // Base64
}> {
  const enc = new TextEncoder();

  // 1. Generate unique IV per secret
  const iv = crypto.getRandomValues(new Uint8Array(12));

  // 2. Import project vault key
  const key = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(projectVaultKey),
    "AES-GCM",
    false,
    ["encrypt"]
  );

  // 3. Create AAD binding (prevents moving secret to different context)
  const aad = enc.encode(
    `org:${metadata.orgId}:project:${metadata.projectId}:env:${metadata.envId}:secret:${metadata.secretId}`
  );

  // 4. Encrypt value
  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    key,
    enc.encode(secretValue)
  );

  return {
    encryptedValue: arrayBufferToBase64(encryptedBuffer),
    encryptedValueIV: arrayBufferToBase64(iv.buffer),
  };
}

/**
 * Decrypt secret value with AAD verification
 *
 * @param encryptedValue - Base64 encrypted value from DB
 * @param encryptedValueIV - Base64 IV from DB
 * @param projectVaultKey - Base64 plaintext project vault key
 * @param metadata - Org/project/env/secret IDs for AAD verification
 * @returns Plaintext secret value
 * @throws Error if decryption fails (wrong key or tampered data)
 */
export async function decryptSecret(
  encryptedValue: string,
  encryptedValueIV: string,
  projectVaultKey: string,
  metadata: SecretMetadata
): Promise<string> {
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const key = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(projectVaultKey),
    "AES-GCM",
    false,
    ["decrypt"]
  );

  const aad = enc.encode(
    `org:${metadata.orgId}:project:${metadata.projectId}:env:${metadata.envId}:secret:${metadata.secretId}`
  );

  try {
    const decryptedBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: base64ToArrayBuffer(encryptedValueIV),
        additionalData: aad,
      },
      key,
      base64ToArrayBuffer(encryptedValue)
    );

    return dec.decode(decryptedBuffer);
  } catch (error) {
    throw new Error(
      "Decryption failed: Invalid key or tampered ciphertext. The secret may have been moved to a different context."
    );
  }
}
