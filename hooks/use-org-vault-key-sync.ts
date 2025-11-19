/**
 * Organization Vault Key Sync Hook
 *
 * Automatically loads missing org vault keys into sessionStorage when:
 * - Organizations are loaded
 * - User switches organizations
 * - A new organization is joined mid-session
 *
 * Pattern mirrors the unlock flow from /app/(vault-unlock)/unlock/page.tsx
 */

import { useQuery } from "@tanstack/react-query";
import { unwrapOrgVaultKey } from "@/lib/organizations/crypto";
import { getVaultKey } from "@/lib/vault/session";

interface OrgVaultKeyData {
  organizationId: string;
  wrappedVaultKey: string;
  wrappedKeyIV: string;
}

interface UserCryptoResponse {
  kdfSalt: string;
  kdfAlgorithm: string;
  kdfIterations: number;
  orgKeys: OrgVaultKeyData[];
}

/**
 * Check if org vault key exists in sessionStorage
 */
function hasOrgVaultKey(orgId: string): boolean {
  if (typeof window === 'undefined') return false;
  return sessionStorage.getItem(`keyvault-org-vault-key-${orgId}`) !== null;
}

/**
 * Sync missing org vault keys into sessionStorage
 *
 * @param organizationIds - Array of org IDs to sync
 * @param userId - Current user ID (for AAD binding)
 */
export function useOrgVaultKeySync(organizationIds: string[], userId: string | undefined) {
  return useQuery({
    queryKey: ['org-vault-key-sync', organizationIds, userId],
    queryFn: async () => {
      // Check prerequisites
      const personalVaultKey = getVaultKey();
      if (!personalVaultKey) {
        console.debug('[useOrgVaultKeySync] Personal vault not unlocked, skipping');
        return { synced: 0, skipped: organizationIds.length };
      }

      if (!userId) {
        console.debug('[useOrgVaultKeySync] No user ID, skipping');
        return { synced: 0, skipped: organizationIds.length };
      }

      // Filter orgs that are missing from sessionStorage
      const missingOrgIds = organizationIds.filter(orgId => !hasOrgVaultKey(orgId));

      if (missingOrgIds.length === 0) {
        console.debug('[useOrgVaultKeySync] All org keys already in sessionStorage');
        return { synced: 0, skipped: organizationIds.length };
      }

      console.debug(`[useOrgVaultKeySync] Syncing ${missingOrgIds.length} missing org keys:`, missingOrgIds);

      // Fetch all org keys from API
      const response = await fetch('/api/users/me/crypto');
      if (!response.ok) {
        throw new Error(`Failed to fetch org keys: ${response.statusText}`);
      }

      const data: UserCryptoResponse = await response.json();

      // Filter to only the missing org keys
      const keysToSync = data.orgKeys.filter(orgKey =>
        missingOrgIds.includes(orgKey.organizationId)
      );

      let syncedCount = 0;
      let errorCount = 0;

      // Unwrap and store each missing org key
      for (const orgKey of keysToSync) {
        try {
          const unwrappedOrgKey = await unwrapOrgVaultKey(
            orgKey.wrappedVaultKey,
            orgKey.wrappedKeyIV,
            personalVaultKey,
            userId
          );

          sessionStorage.setItem(
            `keyvault-org-vault-key-${orgKey.organizationId}`,
            unwrappedOrgKey
          );

          syncedCount++;
          console.debug(`[useOrgVaultKeySync] ✓ Synced org key for ${orgKey.organizationId}`);
        } catch (error) {
          errorCount++;
          console.error(
            `[useOrgVaultKeySync] ✗ Failed to unwrap org key for ${orgKey.organizationId}:`,
            error
          );
          // Continue with other keys - some orgs may not have keys yet
        }
      }

      console.debug(`[useOrgVaultKeySync] Sync complete: ${syncedCount} synced, ${errorCount} errors`);

      return {
        synced: syncedCount,
        errors: errorCount,
        total: missingOrgIds.length,
      };
    },
    // Only run when we have org IDs and user ID
    enabled: organizationIds.length > 0 && !!userId,
    // Don't retry on failure (non-critical operation)
    retry: false,
    // Cache for 5 minutes to avoid redundant syncs
    staleTime: 5 * 60 * 1000,
    // Refetch when window regains focus (user might have joined new org in another tab)
    refetchOnWindowFocus: true,
  });
}

/**
 * Manually trigger sync for a specific organization
 * Useful when user switches organizations or joins a new one
 */
export async function syncOrgVaultKey(orgId: string, userId: string): Promise<boolean> {
  // Check if already in sessionStorage
  if (hasOrgVaultKey(orgId)) {
    console.debug(`[syncOrgVaultKey] Org key for ${orgId} already in sessionStorage`);
    return true;
  }

  // Check personal vault key
  const personalVaultKey = getVaultKey();
  if (!personalVaultKey) {
    console.debug('[syncOrgVaultKey] Personal vault not unlocked');
    return false;
  }

  try {
    // Fetch org keys
    const response = await fetch('/api/users/me/crypto');
    if (!response.ok) {
      console.error('[syncOrgVaultKey] Failed to fetch org keys:', response.statusText);
      return false;
    }

    const data: UserCryptoResponse = await response.json();

    // Find the specific org key
    const orgKey = data.orgKeys.find(k => k.organizationId === orgId);
    if (!orgKey) {
      console.debug(`[syncOrgVaultKey] No UserVaultKey found for ${orgId} (member might not have access yet)`);
      return false;
    }

    // Unwrap and store
    const unwrappedOrgKey = await unwrapOrgVaultKey(
      orgKey.wrappedVaultKey,
      orgKey.wrappedKeyIV,
      personalVaultKey,
      userId
    );

    sessionStorage.setItem(
      `keyvault-org-vault-key-${orgId}`,
      unwrappedOrgKey
    );

    console.debug(`[syncOrgVaultKey] ✓ Synced org key for ${orgId}`);
    return true;
  } catch (error) {
    console.error(`[syncOrgVaultKey] Failed to sync org key for ${orgId}:`, error);
    return false;
  }
}
