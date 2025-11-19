/**
 * Vault Session Management (SessionStorage-based)
 *
 * This manages the vault unlock state separately from Better Auth session.
 * - Better Auth session = User authenticated (can access dashboard)
 * - Vault session = Vault unlocked (can view/decrypt secrets)
 *
 * Security properties:
 * - Vault key stored in SessionStorage (cleared on tab close or logout)
 * - No auto-lock timeout (stays unlocked for entire browser session)
 */

const VAULT_SESSION_KEY = 'keyvault-session';
const VAULT_KEY_STORAGE = 'keyvault-vault-key';
const VAULT_SALT_STORAGE = 'keyvault-vault-salt';

interface VaultSession {
  isUnlocked: boolean;
  lastActivityAt: number;
}

/**
 * Get current vault session from SessionStorage
 */
export function getVaultSession(): VaultSession | null {
  if (typeof window === 'undefined') return null;

  try {
    const stored = sessionStorage.getItem(VAULT_SESSION_KEY);
    if (!stored) return null;
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

/**
 * Mark vault as unlocked and store vault key and salt in SessionStorage
 *
 * @param vaultKey - Base64-encoded vault key (unwrapped from Web Worker)
 * @param kdfSalt - Base64-encoded KDF salt (for validation)
 */
export function setVaultUnlocked(vaultKey: string, kdfSalt?: string): void {
  if (typeof window === 'undefined') return;

  const session: VaultSession = {
    isUnlocked: true,
    lastActivityAt: Date.now(),
  };

  sessionStorage.setItem(VAULT_SESSION_KEY, JSON.stringify(session));
  sessionStorage.setItem(VAULT_KEY_STORAGE, vaultKey);

  if (kdfSalt) {
    sessionStorage.setItem(VAULT_SALT_STORAGE, kdfSalt);
  }
}

/**
 * Get the unwrapped vault key from SessionStorage
 * Returns null if vault is locked or session expired
 */
export function getVaultKey(): string | null {
  if (typeof window === 'undefined') return null;
  if (!isVaultUnlocked()) return null;

  return sessionStorage.getItem(VAULT_KEY_STORAGE);
}

/**
 * Get the KDF salt from SessionStorage
 * Used to verify if the local key matches the server's expected salt
 */
export function getVaultSalt(): string | null {
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem(VAULT_SALT_STORAGE);
}

/**
 * Update last activity timestamp (no-op, kept for backward compatibility)
 */
export function updateActivity(): void {
  // No-op: we no longer track activity or auto-lock
  // Kept for backward compatibility with existing code
}

/**
 * Check if vault session has expired
 * Always returns false - we no longer use session expiry
 */
export function isSessionExpired(): boolean {
  return false;
}

/**
 * Lock the vault (clear session and ALL vault-related keys)
 */
export function lockVault(): void {
  if (typeof window === 'undefined') return;

  // Clear personal vault session
  sessionStorage.removeItem(VAULT_SESSION_KEY);
  sessionStorage.removeItem(VAULT_KEY_STORAGE);
  sessionStorage.removeItem(VAULT_SALT_STORAGE);

  // Clear ALL derived organization vault keys
  // Copy keys first to avoid mutation during iteration
  const keys = Object.keys(sessionStorage);
  keys.forEach(key => {
    // Clear org vault keys
    if (key.startsWith('keyvault-org-vault-key-')) {
      sessionStorage.removeItem(key);
    }
    // Future-proof: clear any other keyvault- prefixed keys except onboarding
    if (key.startsWith('keyvault-') && !key.startsWith('onboarding-')) {
      sessionStorage.removeItem(key);
    }
  });
}

/**
 * Check if vault is currently unlocked
 * Returns true if vault is marked as unlocked in sessionStorage
 */
export function isVaultUnlocked(): boolean {
  const session = getVaultSession();
  return session?.isUnlocked === true;
}

/**
 * Get remaining time before auto-lock (deprecated)
 * Always returns 0 - we no longer use session expiry
 */
export function getRemainingTime(): number {
  return 0;
}
