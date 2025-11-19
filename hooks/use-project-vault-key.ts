/**
 * Project Vault Key Hook
 * Fetches and unwraps project vault key using user's personal vault key
 */

import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-client";
import {
  unwrapProjectVaultKey,
  unwrapUserProjectKey,
} from "@/lib/projects/crypto";
import { getVaultSalt } from "@/lib/vault/session";

interface ProjectVaultKeyData {
  hasKey: boolean;
  keyType?: "org" | "user";
  wrappedProjectKey?: string;
  wrappedKeyIV?: string;
  kdfSalt?: string;
  organizationId?: string;
  message?: string;
}

/**
 * Fetch and unwrap project vault key for current user
 * Returns null if user hasn't unlocked their personal vault yet
 * Returns null if user doesn't have access to the project key yet (pending share)
 */
export function useProjectVaultKey(projectId: string | null | undefined) {
  const { data: session } = useSession();

  // Check prerequisites BEFORE enabling query to avoid race conditions
  const personalVaultKeyB64 = typeof window !== "undefined"
    ? sessionStorage.getItem("keyvault-vault-key")
    : null;

  const isEnabled =
    !!projectId &&
    !!session?.user?.id &&
    !!personalVaultKeyB64; // Ensure vault is unlocked before fetching

  return useQuery({
    queryKey: ["project-vault-key", projectId],
    queryFn: async (): Promise<string | null> => {
      if (!projectId || !session?.user?.id) {
        console.log("[useProjectVaultKey] Missing projectId or userId");
        return null;
      }

      // Double-check personal vault key is available (defense against race conditions)
      const vaultKey = sessionStorage.getItem("keyvault-vault-key");
      if (!vaultKey) {
        console.warn("[useProjectVaultKey] Personal vault key not found in sessionStorage");
        return null;
      }

      // Fetch project vault key from API
      const res = await fetch(`/api/projects/${projectId}/vault-key`);

      if (!res.ok) {
        if (res.status === 403) {
          console.error("[useProjectVaultKey] Access denied (403)");
          throw new Error("Access denied to this project");
        }
        console.error("[useProjectVaultKey] API error:", res.status);
        throw new Error("Failed to fetch project vault key");
      }

      const data: ProjectVaultKeyData = await res.json();

      if (!data.hasKey || !data.wrappedProjectKey || !data.wrappedKeyIV) {
        // User has access but no key yet (pending key share)
        console.log("[useProjectVaultKey] No key available yet (pending share)");
        return null;
      }

      console.log("[useProjectVaultKey] Unwrapping key:", {
        keyType: data.keyType,
        userId: session.user.id,
        projectId,
        hasKdfSalt: !!data.kdfSalt,
      });

      // Handle different key types based on how the key was wrapped
      if (data.keyType === "org") {
        // Creator/owner flow: project's main vault key wrapped with creator's personal vault key
        // Uses 2-layer hierarchy: Personal Vault Key → Project Vault Key → Secrets
        try {
          const projectVaultKeyB64 = await unwrapProjectVaultKey(
            data.wrappedProjectKey,
            data.wrappedKeyIV,
            vaultKey,
            session.user.id,
            projectId
          );

          console.log("[useProjectVaultKey] Successfully unwrapped project key (org type)");
          return projectVaultKeyB64;
        } catch (unwrapError) {
          console.error("[useProjectVaultKey] Failed to decrypt project key (org type):", {
            errorName: unwrapError instanceof Error ? unwrapError.name : typeof unwrapError,
            errorMessage: unwrapError instanceof Error ? unwrapError.message : String(unwrapError),
            userId: session.user.id,
            projectId,
            vaultKeyLength: vaultKey.length,
          });

          if (unwrapError instanceof Error && unwrapError.name === "OperationError") {
            throw new Error(
              "Failed to decrypt project key. This usually means you're not the project creator. " +
              "If you were invited to this project, please ask the owner to share access with you."
            );
          }

          throw unwrapError;
        }
      } else {
        // Shared member flow: user's personal copy of the project vault key
        // The project key was shared via RSA and re-wrapped with this user's personal vault key

        // Validate KDF salt to prevent using wrong key (e.g. after DB reset)
        const localSalt = getVaultSalt();

        if (!localSalt) {
          console.error("[useProjectVaultKey] KDF salt not found in localStorage");
          throw new Error(
            "Your local vault configuration is incomplete. Please sign out and sign back in to fix this."
          );
        }

        if (data.kdfSalt && localSalt !== data.kdfSalt) {
          console.error("[useProjectVaultKey] KDF salt mismatch:", {
            local: localSalt,
            server: data.kdfSalt
          });
          throw new Error(
            "Your local vault is out of sync with the server. This usually happens after a database reset. " +
            "Please sign out and sign back in to fix this."
          );
        }

        console.log("[useProjectVaultKey] KDF salt validation passed");

        try {
          const projectVaultKeyB64 = await unwrapUserProjectKey(
            data.wrappedProjectKey,
            data.wrappedKeyIV,
            vaultKey,
            session.user.id,
            projectId
          );

          console.log("[useProjectVaultKey] Successfully unwrapped project key (user type)");
          return projectVaultKeyB64;
        } catch (unwrapError) {
          console.error("[useProjectVaultKey] User-level unwrapping failed:", unwrapError);
          console.error("[useProjectVaultKey] Unwrap error details:", {
            errorMessage: unwrapError instanceof Error ? unwrapError.message : String(unwrapError),
            errorName: unwrapError instanceof Error ? unwrapError.name : typeof unwrapError,
            errorStack: unwrapError instanceof Error ? unwrapError.stack : undefined,
            wrappedKeyLength: data.wrappedProjectKey?.length,
            ivLength: data.wrappedKeyIV?.length,
            vaultKeyLength: vaultKey.length,
            localSalt,
            serverKdfSalt: data.kdfSalt,
          });

          if (unwrapError instanceof Error && unwrapError.name === "OperationError") {
            throw new Error(
              "Your shared project key is corrupted. Please ask the project owner to re-share access."
            );
          }

          throw new Error(`Failed to unwrap user project key: ${unwrapError instanceof Error ? unwrapError.message : String(unwrapError)}`);
        }
      }
    },
    enabled: isEnabled,
    staleTime: 5 * 60 * 1000, // 5 minutes (project keys don't change often)
    retry: (failureCount, error) => {
      // Retry up to 2 times for transient errors (race conditions, network issues)
      // Don't retry for permission errors or permanent failures
      if (error instanceof Error) {
        if (error.message.includes("Access denied")) return false;
        if (error.message.includes("out of sync")) return false;
      }
      return failureCount < 2;
    },
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 3000), // 1s, 2s, 3s
    refetchOnMount: false, // Prevent unnecessary refetches that might hit race conditions
  });
}
