/**
 * Crypto Utilities for KeyVault
 * - Base64 ↔ ArrayBuffer conversion
 * - Recovery key download
 */

/**
 * Convert ArrayBuffer to Base64 string
 * Used for encoding binary crypto materials (keys, IVs, salts) for transmission/storage
 */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Convert Base64 string to ArrayBuffer
 * Used for decoding stored crypto materials back to binary format
 */
export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Download recovery key as a .txt file
 * This is the user's ONLY chance to save their recovery key
 *
 * @param recoveryKey - The recovery key (e.g., "ALPHA-BRAVO-CHARLIE-DELTA-ECHO-FOXTROT")
 */
export function downloadRecoveryKey(recoveryKey: string): void {
  const content = `KeyVault Recovery Key
=====================

Your recovery key: ${recoveryKey}

IMPORTANT:
- Save this key in a secure location (password manager, safe, etc.)
- This key can recover your vault if you forget your master password
- We cannot recover this key for you
- Do not share this key with anyone

Generated: ${new Date().toISOString()}
`;

  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'keyvault-recovery-key.txt';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Validate password strength
 * Returns a score from 0-100 and a label (Weak/Medium/Strong)
 */
export function calculatePasswordStrength(password: string): {
  score: number;
  label: 'Weak' | 'Medium' | 'Strong';
  color: string;
} {
  let score = 0;

  // Length scoring
  if (password.length >= 8) score += 25;
  if (password.length >= 12) score += 25;

  // Character diversity scoring
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 20;
  if (/[0-9]/.test(password)) score += 15;
  if (/[^a-zA-Z0-9]/.test(password)) score += 15; // Special characters

  // Determine label and color
  if (score < 40) {
    return { score, label: 'Weak', color: 'text-destructive' };
  } else if (score < 70) {
    return { score, label: 'Medium', color: 'text-orange-500' };
  } else {
    return { score, label: 'Strong', color: 'text-green-500' };
  }
}

/**
 * Validate password against requirements
 * - Min 8 characters
 * - At least 1 uppercase letter
 * - At least 1 number
 */
export function validatePassword(password: string): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (password.length < 8) {
    errors.push('Password must be at least 8 characters');
  }

  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least 1 uppercase letter');
  }

  if (!/[0-9]/.test(password)) {
    errors.push('Password must contain at least 1 number');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
