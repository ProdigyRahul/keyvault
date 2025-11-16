/**
 * RSA Cryptography Utilities for Zero-Knowledge Key Sharing
 * Day 8-10: Team Collaboration & Invites
 * 
 * These functions enable secure key sharing between team members without
 * the server ever seeing plaintext vault keys (zero-knowledge architecture).
 */

import { arrayBufferToBase64, base64ToArrayBuffer } from './utils';

/**
 * Generate RSA keypair and encrypt private key with personal vault key
 * 
 * @param userId - User ID for AAD
 * @param personalVaultKey - User's personal vault key (AES-256) for encrypting private key
 * @returns Public key (Base64 SPKI), encrypted private key, and IV
 */
export async function generateAndEncryptRSAKeyPair(
  userId: string,
  personalVaultKey: CryptoKey
): Promise<{
  publicKeySpkiB64: string;
  encryptedPrivatePkcs8B64: string;
  encryptedPrivateIVB64: string;
}> {
  // Generate RSA-OAEP keypair (3072 bits for long-term security)
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 3072,
      publicExponent: new Uint8Array([1, 0, 1]), // 65537 (standard)
      hash: 'SHA-256',
    },
    true, // extractable
    ['encrypt', 'decrypt']
  );

  // Export public key (SPKI format, Base64) - visible to all org members
  const publicKeySpki = await crypto.subtle.exportKey('spki', keyPair.publicKey);
  const publicKeySpkiB64 = arrayBufferToBase64(publicKeySpki);

  // Export private key (PKCS#8 format)
  const privatePkcs8 = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);

  // Encrypt private key with personal vault key (AES-GCM + AAD for binding)
  const enc = new TextEncoder();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = enc.encode(`user:${userId}:privateKey`);

  const encryptedPrivatePkcs8 = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: aad,
    },
    personalVaultKey,
    privatePkcs8
  );

  return {
    publicKeySpkiB64,
    encryptedPrivatePkcs8B64: arrayBufferToBase64(encryptedPrivatePkcs8),
    encryptedPrivateIVB64: arrayBufferToBase64(iv.buffer),
  };
}

/**
 * Wrap organization vault key with recipient's RSA public key
 * (Admin shares key with new member)
 * 
 * @param orgVaultKeyB64 - Organization vault key (Base64, AES-256)
 * @param recipientPublicKeySpkiB64 - Recipient's public key (Base64 SPKI format)
 * @returns RSA-wrapped org vault key (Base64)
 */
export async function wrapOrgVaultKeyWithRSA(
  orgVaultKeyB64: string,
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

  // Encrypt org vault key with RSA public key
  const orgVaultKey = base64ToArrayBuffer(orgVaultKeyB64);
  const rsaWrappedOrgVaultKey = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    publicKey,
    orgVaultKey
  );

  return arrayBufferToBase64(rsaWrappedOrgVaultKey);
}

/**
 * Unwrap organization vault key using RSA private key
 * (Invitee decrypts key share from admin)
 * 
 * @param rsaWrappedOrgVaultKeyB64 - RSA-wrapped org vault key (from admin)
 * @param encryptedPrivatePkcs8B64 - User's encrypted RSA private key
 * @param encryptedPrivateIVB64 - IV for private key decryption
 * @param personalVaultKey - User's personal vault key
 * @param userId - User ID for AAD
 * @returns Unwrapped org vault key (Base64)
 */
export async function unwrapOrgVaultKeyWithRSA(
  rsaWrappedOrgVaultKeyB64: string,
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

  // Step 3: Decrypt org vault key with RSA private key
  const rsaWrappedOrgVaultKey = base64ToArrayBuffer(rsaWrappedOrgVaultKeyB64);
  const orgVaultKey = await crypto.subtle.decrypt(
    { name: 'RSA-OAEP' },
    privateKey,
    rsaWrappedOrgVaultKey
  );

  return arrayBufferToBase64(orgVaultKey);
}

/**
 * Re-wrap org vault key with personal vault key (AES-GCM)
 * (Invitee finalizes key share by storing it encrypted with their personal key)
 * 
 * @param orgVaultKeyB64 - Plaintext org vault key (in memory only)
 * @param personalVaultKey - User's personal vault key
 * @param userId - User ID for AAD
 * @param orgId - Organization ID for AAD
 * @param kdfSalt - User's existing KDF salt (from User model)
 * @returns Wrapped vault key, IV, and salt
 */
export async function rewrapOrgVaultKeyWithPersonalKey(
  orgVaultKeyB64: string,
  personalVaultKey: CryptoKey,
  userId: string,
  orgId: string,
  kdfSalt: string
): Promise<{
  wrappedVaultKey: string;
  wrappedKeyIV: string;
  kdfSalt: string;
}> {
  const enc = new TextEncoder();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = enc.encode(`user:${userId}|org:${orgId}`);
  const orgVaultKey = base64ToArrayBuffer(orgVaultKeyB64);

  const wrappedVaultKey = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: aad,
    },
    personalVaultKey,
    orgVaultKey
  );

  return {
    wrappedVaultKey: arrayBufferToBase64(wrappedVaultKey),
    wrappedKeyIV: arrayBufferToBase64(iv.buffer),
    kdfSalt, // Return existing salt (from User model)
  };
}
