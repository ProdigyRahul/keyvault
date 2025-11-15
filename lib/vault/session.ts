/**
 * Vault Session Management (SessionStorage-based)
 *
 * This manages the vault unlock state separately from Better Auth session.
 * - Better Auth session = User authenticated (can access dashboard)
 * - Vault session = Vault unlocked (can view/decrypt secrets)
 *
 * Security properties:
 * - Vault key stored in SessionStorage (cleared on tab close)
 * - Auto-lock after 30 minutes of inactivity
 * - Activity tracking for auto-lock mechanism
 */

const VAULT_SESSION_KEY = 'keyvault-session';
const VAULT_KEY_STORAGE = 'keyvault-vault-key';
const THIRTY_MINUTES = 30 * 60 * 1000; // 30 minutes in milliseconds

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
 * Mark vault as unlocked and store vault key in SessionStorage
 *
 * @param vaultKey - Base64-encoded vault key (unwrapped from Web Worker)
 */
export function setVaultUnlocked(vaultKey: string): void {
  if (typeof window === 'undefined') return;

  const session: VaultSession = {
    isUnlocked: true,
    lastActivityAt: Date.now(),
  };

  sessionStorage.setItem(VAULT_SESSION_KEY, JSON.stringify(session));
  sessionStorage.setItem(VAULT_KEY_STORAGE, vaultKey);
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
 * Update last activity timestamp (call on user interaction)
 * This prevents auto-lock while user is actively using the app
 */
export function updateActivity(): void {
  if (typeof window === 'undefined') return;

  const session = getVaultSession();
  if (session && session.isUnlocked) {
    session.lastActivityAt = Date.now();
    sessionStorage.setItem(VAULT_SESSION_KEY, JSON.stringify(session));
  }
}

/**
 * Check if vault session has expired (30 min inactivity)
 */
export function isSessionExpired(): boolean {
  const session = getVaultSession();
  if (!session || !session.isUnlocked) return true;

  return Date.now() - session.lastActivityAt > THIRTY_MINUTES;
}

/**
 * Lock the vault (clear session and vault key)
 */
export function lockVault(): void {
  if (typeof window === 'undefined') return;

  sessionStorage.removeItem(VAULT_SESSION_KEY);
  sessionStorage.removeItem(VAULT_KEY_STORAGE);
}

/**
 * Check if vault is currently unlocked
 * Returns true only if:
 * 1. Vault is marked as unlocked
 * 2. Session has not expired (< 30 min inactivity)
 */
export function isVaultUnlocked(): boolean {
  const session = getVaultSession();
  return session?.isUnlocked === true && !isSessionExpired();
}

/**
 * Get remaining time before auto-lock (in seconds)
 * Returns 0 if vault is locked or session expired
 */
export function getRemainingTime(): number {
  const session = getVaultSession();
  if (!session || !session.isUnlocked) return 0;

  const elapsed = Date.now() - session.lastActivityAt;
  const remaining = THIRTY_MINUTES - elapsed;

  return remaining > 0 ? Math.floor(remaining / 1000) : 0;
}
