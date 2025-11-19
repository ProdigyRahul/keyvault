/**
 * Project Key Sharing Utilities (RSA-based)
 * Enables secure project key sharing between users without org vault
 *
 * Architecture: User Vault → Project Vault → Secrets
 * (Removes org vault layer for simplicity)
 */

import { arrayBufferToBase64, base64ToArrayBuffer } from '../crypto/utils';

/**
 * Wrap project vault key with recipient's RSA public key
 * (Project member shares key with new member)
 *
 * @param projectVaultKeyB64 - Project vault key (Base64, AES-256)
 * @param recipientPublicKeySpkiB64 - Recipient's public key (Base64 SPKI format)
 * @returns RSA-wrapped project vault key (Base64)
 */
export async function wrapProjectKeyWithRSA(
  projectVaultKeyB64: string,
  recipientPublicKeySpkiB64: string
): Promise<string> {
  // Import recipient's RSA public key
  const publicKeySpki = base64ToArrayBuffer(recipientPublicKeySpkiB64);
  const publicKey = await crypto.subtle.importKey(
    'spki',
    publicKeySpki,
    {
      name: 'RSA-OAEP',
      hash: 'SHA-256',
    },
    false,
    ['encrypt']
  );

  // Encrypt project vault key with RSA public key
  const projectVaultKey = base64ToArrayBuffer(projectVaultKeyB64);
  const rsaWrappedProjectKey = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    publicKey,
    projectVaultKey
  );

  return arrayBufferToBase64(rsaWrappedProjectKey);
}

/**
 * Unwrap project vault key using RSA private key
 * (New member decrypts key share from existing member)
 *
 * @param rsaWrappedProjectKeyB64 - RSA-wrapped project vault key
 * @param encryptedPrivatePkcs8B64 - User's encrypted RSA private key
 * @param encryptedPrivateIVB64 - IV for private key decryption
 * @param personalVaultKey - User's personal vault key
 * @param userId - User ID for AAD
 * @returns Unwrapped project vault key (Base64)
 */
export async function unwrapProjectKeyWithRSA(
  rsaWrappedProjectKeyB64: string,
  encryptedPrivatePkcs8B64: string,
  encryptedPrivateIVB64: string,
  personalVaultKey: CryptoKey,
  userId: string
): Promise<string> {
  // Step 1: Decrypt RSA private key with personal vault key (AES-GCM)
  const enc = new TextEncoder();
  const iv = base64ToArrayBuffer(encryptedPrivateIVB64);
  const aad = enc.encode(`user:${userId}:privateKey`);
  const encryptedPrivatePkcs8 = base64ToArrayBuffer(encryptedPrivatePkcs8B64);

  const privatePkcs8 = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: aad,
    },
    personalVaultKey,
    encryptedPrivatePkcs8
  );

  // Step 2: Import RSA private key
  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    privatePkcs8,
    {
      name: 'RSA-OAEP',
      hash: 'SHA-256',
    },
    false,
    ['decrypt']
  );

  // Step 3: Decrypt project vault key with RSA private key
  const rsaWrappedProjectKey = base64ToArrayBuffer(rsaWrappedProjectKeyB64);
  const projectVaultKey = await crypto.subtle.decrypt(
    { name: 'RSA-OAEP' },
    privateKey,
    rsaWrappedProjectKey
  );

  return arrayBufferToBase64(projectVaultKey);
}

/**
 * Re-wrap project vault key with personal vault key (AES-GCM)
 * (New member finalizes key share by storing it encrypted with their personal key)
 *
 * @param projectVaultKeyB64 - Plaintext project vault key (in memory only)
 * @param personalVaultKey - User's personal vault key
 * @param userId - User ID for AAD
 * @param projectId - Project ID for AAD
 * @param kdfSalt - User's existing KDF salt (from User model)
 * @returns Wrapped project key, IV, and salt
 */
export async function rewrapProjectKeyWithPersonalKey(
  projectVaultKeyB64: string,
  personalVaultKey: CryptoKey,
  userId: string,
  projectId: string,
  kdfSalt: string
): Promise<{
  wrappedProjectKey: string;
  wrappedKeyIV: string;
  kdfSalt: string;
}> {
  const enc = new TextEncoder();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = enc.encode(`user:${userId}|project:${projectId}`);
  const projectVaultKey = base64ToArrayBuffer(projectVaultKeyB64);

  const wrappedProjectKey = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: aad,
    },
    personalVaultKey,
    projectVaultKey
  );

  return {
    wrappedProjectKey: arrayBufferToBase64(wrappedProjectKey),
    wrappedKeyIV: arrayBufferToBase64(iv.buffer),
    kdfSalt, // Return existing salt (from User model)
  };
}
