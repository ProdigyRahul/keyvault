/**
 * Vault Session Management (SessionStorage + Cookie persistence)
 *
 * This manages the vault unlock state separately from Better Auth session.
 * - Better Auth session = User authenticated (can access dashboard)
 * - Vault session = Vault unlocked (can view/decrypt secrets)
 *
 * Security properties:
 * - Vault key stored in SessionStorage for current tab (fast access)
 * - Vault key also persisted in a cookie with 24-hour max-age (browser-enforced expiry)
 * - Cookie attributes: Secure (HTTPS only), SameSite=Strict (CSRF protection)
 * - Browser automatically deletes expired cookies - no JS check needed
 * - Cleared on explicit sign-out
 */

const VAULT_SESSION_KEY = 'keyvault-session';
const VAULT_KEY_STORAGE = 'keyvault-vault-key';
const VAULT_SALT_STORAGE = 'keyvault-vault-salt';

// Cookie name for persistence
const VAULT_COOKIE_NAME = 'keyvault-vault-session';

// Default unlock duration: 24 hours in seconds (for cookie max-age)
const DEFAULT_UNLOCK_DURATION_SECONDS = 24 * 60 * 60;

interface VaultSession {
  isUnlocked: boolean;
  lastActivityAt: number;
}

interface PersistedVaultData {
  key: string;
  salt?: string;
}

/**
 * Set vault data in a cookie with automatic expiration
 * Uses Secure and SameSite=Strict for security
 */
function setVaultCookie(vaultKey: string, salt?: string): void {
  if (typeof window === 'undefined') return;

  try {
    const data: PersistedVaultData = { key: vaultKey };
    if (salt) {
      data.salt = salt;
    }

    const value = encodeURIComponent(JSON.stringify(data));
    const maxAge = DEFAULT_UNLOCK_DURATION_SECONDS;

    // Build cookie string with security attributes
    // Note: In development (localhost), Secure might not work, so we check
    const isSecure = window.location.protocol === 'https:';
    const secureFlag = isSecure ? '; Secure' : '';

    document.cookie = `${VAULT_COOKIE_NAME}=${value}; max-age=${maxAge}; path=/${secureFlag}; SameSite=Strict`;
  } catch (e) {
    console.warn('Failed to set vault cookie:', e);
  }
}

/**
 * Get vault data from cookie
 * Returns null if cookie doesn't exist or is invalid
 */
function getVaultCookie(): PersistedVaultData | null {
  if (typeof window === 'undefined') return null;

  try {
    const cookies = document.cookie.split(';');
    for (const cookie of cookies) {
      const [name, ...valueParts] = cookie.trim().split('=');
      if (name === VAULT_COOKIE_NAME) {
        const value = valueParts.join('='); // Handle values with '=' in them
        if (!value) return null;
        return JSON.parse(decodeURIComponent(value));
      }
    }
    return null;
  } catch (e) {
    console.warn('Failed to read vault cookie:', e);
    return null;
  }
}

/**
 * Clear the vault cookie by setting max-age to 0
 */
function clearVaultCookie(): void {
  if (typeof window === 'undefined') return;

  try {
    const isSecure = window.location.protocol === 'https:';
    const secureFlag = isSecure ? '; Secure' : '';
    document.cookie = `${VAULT_COOKIE_NAME}=; max-age=0; path=/${secureFlag}; SameSite=Strict`;
  } catch (e) {
    // Ignore errors when clearing
  }
}

/**
 * Try to restore vault session from cookie (called when sessionStorage is empty)
 * Returns true if successfully restored, false otherwise
 */
function tryRestoreFromCookie(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    const cookieData = getVaultCookie();

    if (!cookieData || !cookieData.key) {
      return false;
    }

    // Cookie exists and browser hasn't expired it yet - restore to sessionStorage
    const session: VaultSession = {
      isUnlocked: true,
      lastActivityAt: Date.now(),
    };

    sessionStorage.setItem(VAULT_SESSION_KEY, JSON.stringify(session));
    sessionStorage.setItem(VAULT_KEY_STORAGE, cookieData.key);

    if (cookieData.salt) {
      sessionStorage.setItem(VAULT_SALT_STORAGE, cookieData.salt);
    }

    return true;
  } catch (e) {
    console.warn('Failed to restore vault from cookie:', e);
    return false;
  }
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
 * Mark vault as unlocked and store vault key and salt
 * - SessionStorage: for current tab (fast access)
 * - Cookie: for persistence across tab closes (24-hour browser-enforced expiry)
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

  // Store in sessionStorage (current tab - fast access)
  sessionStorage.setItem(VAULT_SESSION_KEY, JSON.stringify(session));
  sessionStorage.setItem(VAULT_KEY_STORAGE, vaultKey);

  if (kdfSalt) {
    sessionStorage.setItem(VAULT_SALT_STORAGE, kdfSalt);
  }

  // Store in cookie (persistence with browser-enforced 24h expiry)
  setVaultCookie(vaultKey, kdfSalt);
}

/**
 * Check if vault is currently unlocked
 * First checks sessionStorage, then tries to restore from cookie if needed
 */
export function isVaultUnlocked(): boolean {
  if (typeof window === 'undefined') return false;

  // Check sessionStorage first (fast path)
  const session = getVaultSession();
  if (session?.isUnlocked === true) {
    return true;
  }

  // Try to restore from cookie (tab was closed but session still valid)
  if (tryRestoreFromCookie()) {
    return true;
  }

  return false;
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
 * Always returns false - expiry is handled by browser cookie mechanism
 */
export function isSessionExpired(): boolean {
  return false;
}

/**
 * Lock the vault (clear session and ALL vault-related keys from both storages)
 */
export function lockVault(): void {
  if (typeof window === 'undefined') return;

  // Clear personal vault session from sessionStorage
  sessionStorage.removeItem(VAULT_SESSION_KEY);
  sessionStorage.removeItem(VAULT_KEY_STORAGE);
  sessionStorage.removeItem(VAULT_SALT_STORAGE);

  // Clear ALL derived organization vault keys from sessionStorage
  // Copy keys first to avoid mutation during iteration
  const sessionKeys = Object.keys(sessionStorage);
  sessionKeys.forEach(key => {
    // Clear org vault keys
    if (key.startsWith('keyvault-org-vault-key-')) {
      sessionStorage.removeItem(key);
    }
    // Future-proof: clear any other keyvault- prefixed keys except onboarding
    if (key.startsWith('keyvault-') && !key.startsWith('onboarding-')) {
      sessionStorage.removeItem(key);
    }
  });

  // Clear the persistence cookie
  clearVaultCookie();
}

/**
 * Get remaining time before unlock expires (in milliseconds)
 * Note: This is approximate since we can't read cookie expiry directly
 * Returns 0 if no cookie exists
 */
export function getRemainingTime(): number {
  if (typeof window === 'undefined') return 0;

  // We can't read the actual cookie expiry time from JavaScript
  // If cookie exists, assume some time is remaining
  const cookieData = getVaultCookie();
  if (cookieData) {
    // Cookie exists, browser hasn't expired it
    // Return a non-zero value to indicate session is active
    // For accurate time, we'd need to store the timestamp separately
    return DEFAULT_UNLOCK_DURATION_SECONDS * 1000;
  }

  return 0;
}
