/**
 * Comprehensive Test: Project Vault Key Crypto Flow
 *
 * This script tests the complete crypto flow for project vault keys:
 * 1. Creator creates project → Wraps key with personal vault key
 * 2. Creator unwraps their own project key
 * 3. Verify AAD format consistency
 *
 * Run with: bun run scripts/test-project-crypto-flow.ts
 */

import { webcrypto } from "node:crypto";

// Polyfill crypto for Node.js
if (!globalThis.crypto) {
  // @ts-expect-error Node.js crypto polyfill
  globalThis.crypto = webcrypto;
}

// ============================================================================
// Crypto Utilities (same as lib/crypto/utils.ts)
// ============================================================================

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return Buffer.from(binary, 'binary').toString('base64');
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = Buffer.from(base64, 'base64').toString('binary');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

// ============================================================================
// Modern Project Crypto Functions (from lib/projects/crypto.ts)
// ============================================================================

async function generateProjectVaultKey(
  personalVaultKeyB64: string,
  userId: string,
  projectId: string
): Promise<{
  projectVaultKey: string;
  wrappedProjectVaultKey: string;
  wrappedProjectVaultKeyIV: string;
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

async function unwrapProjectVaultKey(
  wrappedProjectKey: string,
  wrappedKeyIV: string,
  personalVaultKeyB64: string,
  userId: string,
  projectId: string
): Promise<string> {
  const enc = new TextEncoder();

  try {
    const personalKey = await crypto.subtle.importKey(
      "raw",
      base64ToArrayBuffer(personalVaultKeyB64),
      "AES-GCM",
      false,
      ["decrypt"]
    );

    const aad = enc.encode(`user:${userId}|project:${projectId}`);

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
    throw error;
  }
}

// ============================================================================
// Test Runner
// ============================================================================

async function runCryptoFlowTest() {
  // Test data
  const creatorUserId = "user_creator123";
  const invitedUserId = "user_invited456";
  const projectId = "proj_test789";

  try {
    // TEST 1: Creator creates project and wraps vault key
    const creatorPersonalVaultKey = arrayBufferToBase64(crypto.getRandomValues(new Uint8Array(32)).buffer);

    const { projectVaultKey, wrappedProjectVaultKey, wrappedProjectVaultKeyIV } =
      await generateProjectVaultKey(
        creatorPersonalVaultKey,
        creatorUserId,
        projectId
      );

    // TEST 2: Creator unwraps their own project key
    const unwrappedByCreator = await unwrapProjectVaultKey(
      wrappedProjectVaultKey,
      wrappedProjectVaultKeyIV,
      creatorPersonalVaultKey,
      creatorUserId,
      projectId
    );

    if (unwrappedByCreator !== projectVaultKey) {
      throw new Error("Creator unwrap failed: Keys don't match!");
    }

    // TEST 3: Verify different user can't decrypt
    const invitedUserPersonalVaultKey = arrayBufferToBase64(crypto.getRandomValues(new Uint8Array(32)).buffer);

    try {
      await unwrapProjectVaultKey(
        wrappedProjectVaultKey,
        wrappedProjectVaultKeyIV,
        invitedUserPersonalVaultKey,
        invitedUserId,
        projectId
      );
      throw new Error("SECURITY ISSUE: Different user was able to decrypt!");
    } catch (error) {
      if (error instanceof Error && error.message.includes("SECURITY ISSUE")) {
        throw error;
      }
      // Expected: different user cannot decrypt
    }

    // TEST 4: Verify wrong AAD fails
    const wrongProjectId = "proj_wrong999";

    try {
      await unwrapProjectVaultKey(
        wrappedProjectVaultKey,
        wrappedProjectVaultKeyIV,
        creatorPersonalVaultKey,
        creatorUserId,
        wrongProjectId
      );
      throw new Error("SECURITY ISSUE: Wrong AAD allowed decryption!");
    } catch (error) {
      if (error instanceof Error && error.message.includes("SECURITY ISSUE")) {
        throw error;
      }
      // Expected: wrong AAD prevents decryption
    }

    // All tests passed
    process.exit(0);

  } catch {
    process.exit(1);
  }
}

// Run the test
runCryptoFlowTest();
