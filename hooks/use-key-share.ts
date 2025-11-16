/**
 * Key Share Hook
 * Manages organization key shares for zero-knowledge team collaboration
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-client";
import {
  wrapOrgVaultKeyWithRSA,
  unwrapOrgVaultKeyWithRSA,
  rewrapOrgVaultKeyWithPersonalKey,
} from "@/lib/crypto/rsa";
import { toast } from "sonner";

interface KeyShare {
  id: string;
  rsaWrappedOrgVaultKeyB64: string;
  expiresAt: string;
}

export function useKeyShare(orgId?: string) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();

  // Check for pending key share for current user
  const { data: pendingShareData, isLoading } = useQuery<{
    hasPendingShare: boolean;
    share?: KeyShare;
  }>({
    queryKey: ["pending-key-share", orgId],
    queryFn: async () => {
      if (!orgId) return { hasPendingShare: false };
      const res = await fetch(`/api/organizations/${orgId}/key-shares/mine`);
      if (!res.ok) throw new Error("Failed to fetch pending share");
      return res.json();
    },
    enabled: !!orgId && !!session?.user,
  });

  // Create key share mutation (admin wraps key for new member)
  const createShareMutation = useMutation({
    mutationFn: async (data: { orgId: string; recipientUserId: string }) => {
      if (!session?.user?.id) {
        throw new Error("User session not found");
      }

      // Get org vault key from sessionStorage
      const orgVaultKeyB64 = sessionStorage.getItem(
        `keyvault-org-vault-key-${data.orgId}`
      );
      if (!orgVaultKeyB64) {
        throw new Error("Organization vault not unlocked");
      }

      // Fetch recipient's public key
      const pubKeyRes = await fetch(
        `/api/users/${data.recipientUserId}/keypair`
      );
      if (!pubKeyRes.ok) {
        const error = await pubKeyRes.json();
        throw new Error(
          error.error || "Failed to fetch recipient's public key"
        );
      }
      const { publicKeySpkiB64 } = await pubKeyRes.json();

      // Wrap org vault key with recipient's RSA public key
      const rsaWrappedOrgVaultKeyB64 = await wrapOrgVaultKeyWithRSA(
        orgVaultKeyB64,
        publicKeySpkiB64
      );

      // Send to server
      const res = await fetch(`/api/organizations/${data.orgId}/key-shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientUserId: data.recipientUserId,
          rsaWrappedOrgVaultKeyB64,
        }),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to create key share");
      }

      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["team-members", variables.orgId],
      });
      toast.success("Key share sent successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Complete key share mutation (invitee finalizes access)
  const completeShareMutation = useMutation({
    mutationFn: async (data: { orgId: string; shareId: string }) => {
      if (!session?.user?.id) {
        throw new Error("User session not found");
      }

      // Get personal vault key from sessionStorage
      const personalVaultKeyB64 = sessionStorage.getItem("keyvault-vault-key");
      if (!personalVaultKeyB64) {
        throw new Error("Personal vault not unlocked");
      }

      // Import personal vault key
      const personalVaultKeyBuffer = Uint8Array.from(
        atob(personalVaultKeyB64),
        (c) => c.charCodeAt(0)
      );
      const personalVaultKey = await crypto.subtle.importKey(
        "raw",
        personalVaultKeyBuffer,
        { name: "AES-GCM" },
        false,
        ["encrypt", "decrypt"]
      );

      // Fetch pending share
      const shareRes = await fetch(
        `/api/organizations/${data.orgId}/key-shares/mine`
      );
      if (!shareRes.ok) {
        throw new Error("Failed to fetch pending share");
      }
      const { share } = await shareRes.json();

      if (!share) {
        throw new Error("No pending share found");
      }

      // Fetch user's keypair
      const keypairRes = await fetch("/api/users/keypair");
      if (!keypairRes.ok) {
        throw new Error("Failed to fetch keypair");
      }
      const { keyPair } = await keypairRes.json();

      if (!keyPair) {
        throw new Error("No keypair found. Please generate one first.");
      }

      // Unwrap org vault key with RSA private key
      const orgVaultKeyB64 = await unwrapOrgVaultKeyWithRSA(
        share.rsaWrappedOrgVaultKeyB64,
        keyPair.encryptedPrivatePkcs8B64,
        keyPair.encryptedPrivateIVB64,
        personalVaultKey,
        session.user.id
      );

      // Fetch user's KDF salt
      const userRes = await fetch("/api/user/status");
      const userData = await userRes.json();
      const kdfSalt = userData.user?.kdfSalt;

      if (!kdfSalt) {
        throw new Error("User KDF salt not found");
      }

      // Re-wrap with personal vault key
      const { wrappedVaultKey, wrappedKeyIV } =
        await rewrapOrgVaultKeyWithPersonalKey(
          orgVaultKeyB64,
          personalVaultKey,
          session.user.id,
          data.orgId,
          kdfSalt
        );

      // Send to server
      const res = await fetch(
        `/api/organizations/${data.orgId}/key-shares/${data.shareId}/complete`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ wrappedVaultKey, wrappedKeyIV }),
        }
      );

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to complete key share");
      }

      // Store org vault key in sessionStorage
      sessionStorage.setItem(
        `keyvault-org-vault-key-${data.orgId}`,
        orgVaultKeyB64
      );

      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["pending-key-share", variables.orgId],
      });
      queryClient.invalidateQueries({
        queryKey: ["team-members", variables.orgId],
      });
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("Access granted! You can now view secrets.");
    },
    onError: (error: Error) => {
      console.error("Complete key share error:", error);
      toast.error(error.message);
    },
  });

  return {
    hasPendingShare: pendingShareData?.hasPendingShare ?? false,
    pendingShare: pendingShareData?.share,
    isLoadingPendingShare: isLoading,
    createKeyShare: createShareMutation.mutate,
    isCreatingShare: createShareMutation.isPending,
    completeKeyShare: completeShareMutation.mutate,
    isCompletingShare: completeShareMutation.isPending,
  };
}
