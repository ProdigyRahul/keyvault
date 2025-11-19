/**
 * Project Vault Key Hook
 * Fetches and unwraps project vault key using user's personal vault key
 */

import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-client";
import { unwrapProjectVaultKey, unwrapUserProjectKey } from "@/lib/projects/crypto";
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

  const isEnabled = !!projectId && !!session?.user?.id;
  console.log("[useProjectVaultKey] Hook initialized:", {
    projectId,
    hasSession: !!session,
    userId: session?.user?.id,
    enabled: isEnabled,
  });

  return useQuery({
    queryKey: ["project-vault-key", projectId],
    queryFn: async (): Promise<string | null> => {
      console.log("[useProjectVaultKey] Query function called:", {
        projectId,
        hasSession: !!session,
        userId: session?.user?.id,
      });

      if (!projectId || !session?.user?.id) {
        console.log("[useProjectVaultKey] Missing projectId or session, returning null");
        return null;
      }

      // Fetch project vault key from API
      console.log("[useProjectVaultKey] Fetching from API:", `/api/projects/${projectId}/vault-key`);
      const res = await fetch(`/api/projects/${projectId}/vault-key`);

      console.log("[useProjectVaultKey] API response:", {
        status: res.status,
        ok: res.ok,
      });

      if (!res.ok) {
        if (res.status === 403) {
          console.error("[useProjectVaultKey] Access denied (403)");
          throw new Error("Access denied to this project");
        }
        console.error("[useProjectVaultKey] API error:", res.status);
        throw new Error("Failed to fetch project vault key");
      }

      const data: ProjectVaultKeyData = await res.json();

      console.log("[useProjectVaultKey] API data:", {
        hasKey: data.hasKey,
        keyType: data.keyType,
        hasWrappedKey: !!data.wrappedProjectKey,
        hasIV: !!data.wrappedKeyIV,
        organizationId: data.organizationId,
        message: data.message,
      });

      if (!data.hasKey || !data.wrappedProjectKey || !data.wrappedKeyIV) {
        // User has access but no key yet (pending key share)
        console.log("[useProjectVaultKey] No project key found, returning null");
        return null;
      }

      // Handle different key types based on how the key was wrapped
      if (data.keyType === "org") {
        // Creator/owner flow: org-wrapped key
        console.log("[useProjectVaultKey] Unwrapping org-level project key...");

        if (!data.organizationId) {
          console.error("[useProjectVaultKey] Missing organizationId for org-wrapped key");
          throw new Error("Missing organization ID for key unwrapping");
        }

        const orgVaultKeyB64 = sessionStorage.getItem(`keyvault-org-vault-key-${data.organizationId}`);

        console.log("[useProjectVaultKey] Org vault key check:", {
          hasOrgKey: !!orgVaultKeyB64,
          orgId: data.organizationId,
        });

        if (!orgVaultKeyB64) {
          console.log("[useProjectVaultKey] Org vault not unlocked");
          return null;
        }

        try {
          const projectVaultKeyB64 = await unwrapProjectVaultKey(
            data.wrappedProjectKey,
            data.wrappedKeyIV,
            orgVaultKeyB64,
            data.organizationId,
            projectId
          );

          console.log("[useProjectVaultKey] Successfully unwrapped org-level project key:", {
            keyLength: projectVaultKeyB64?.length,
          });

          return projectVaultKeyB64;
        } catch (unwrapError) {
          console.error("[useProjectVaultKey] Org-level unwrapping failed:", unwrapError);

          if (unwrapError instanceof Error && unwrapError.name === "OperationError") {
            throw new Error(
              "Your project encryption key is corrupted or was created with a different vault. " +
              "This can happen after a database reset. Please delete and recreate this project."
            );
          }

          throw new Error(`Failed to unwrap project vault key: ${unwrapError instanceof Error ? unwrapError.message : String(unwrapError)}`);
        }
      } else {
        // Shared member flow: user-wrapped key
        console.log("[useProjectVaultKey] Unwrapping user-level project key...");

        const personalVaultKeyB64 = sessionStorage.getItem("keyvault-vault-key");

        console.log("[useProjectVaultKey] Personal vault key check:", {
          hasPersonalKey: !!personalVaultKeyB64,
          keyLength: personalVaultKeyB64?.length,
        });

        if (!personalVaultKeyB64) {
          console.log("[useProjectVaultKey] Personal vault not unlocked");
          return null;
        }

        // Validate KDF salt to prevent using wrong key (e.g. after DB reset)
        const localSalt = getVaultSalt();
        if (localSalt && data.kdfSalt && localSalt !== data.kdfSalt) {
          console.error("[useProjectVaultKey] KDF salt mismatch:", {
            local: localSalt,
            server: data.kdfSalt
          });
          throw new Error(
            "Your local vault is out of sync with the server. This usually happens after a database reset. " +
            "Please sign out and sign back in to fix this."
          );
        }

        try {
          const projectVaultKeyB64 = await unwrapUserProjectKey(
            data.wrappedProjectKey,
            data.wrappedKeyIV,
            personalVaultKeyB64,
            session.user.id,
            projectId
          );

          console.log("[useProjectVaultKey] Successfully unwrapped user-level project key:", {
            keyLength: projectVaultKeyB64?.length,
          });

          return projectVaultKeyB64;
        } catch (unwrapError) {
          console.error("[useProjectVaultKey] User-level unwrapping failed:", unwrapError);
          console.error("[useProjectVaultKey] Unwrap error details:", {
            errorMessage: unwrapError instanceof Error ? unwrapError.message : String(unwrapError),
            errorName: unwrapError instanceof Error ? unwrapError.name : typeof unwrapError,
            errorStack: unwrapError instanceof Error ? unwrapError.stack : undefined,
            wrappedKeyLength: data.wrappedProjectKey?.length,
            ivLength: data.wrappedKeyIV?.length,
            personalKeyLength: personalVaultKeyB64?.length,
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
    retry: 1,
  });
}
