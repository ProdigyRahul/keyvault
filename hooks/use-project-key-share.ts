import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSession } from "@/lib/auth-client";
import {
  unwrapProjectKeyWithRSA,
  rewrapProjectKeyWithPersonalKey,
} from "@/lib/projects/key-sharing";

interface ProjectKeyShare {
  id: string;
  projectId: string;
  recipientUserId: string;
  rsaWrappedProjectKeyB64: string;
  createdByUserId: string;
  expiresAt: string;
  claimedAt: string | null;
  createdAt: string;
  project: {
    id: string;
    name: string;
  };
}

/**
 * Check for pending project key shares for the current user
 */
export function useCheckPendingProjectKeyShare(projectId: string | null) {
  const { data: session } = useSession();

  return useQuery<ProjectKeyShare | null>({
    queryKey: ["pending-project-key-share", projectId],
    queryFn: async () => {
      if (!projectId || !session?.user?.id) return null;

      const res = await fetch(`/api/projects/${projectId}/key-shares/mine`);

      if (res.status === 404) {
        // No pending share found
        return null;
      }

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to check for pending key shares");
      }

      const data = await res.json();
      return data.share || null;
    },
    enabled: !!projectId && !!session?.user?.id,
    staleTime: 1000, // Check frequently (1 second)
    refetchOnWindowFocus: true,
  });
}

/**
 * Complete a project key share (auto-finalize access)
 */
export function useCompleteProjectKeyShare() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();

  return useMutation({
    mutationFn: async ({
      projectId,
      shareId,
      rsaWrappedProjectKeyB64,
    }: {
      projectId: string;
      shareId: string;
      rsaWrappedProjectKeyB64: string;
    }) => {
      if (!session?.user?.id) {
        throw new Error("User session not found");
      }

      // Get personal vault key from sessionStorage
      const personalVaultKeyB64 = sessionStorage.getItem("keyvault-vault-key");

      if (!personalVaultKeyB64) {
        throw new Error("Personal vault not unlocked");
      }

      // Import personal vault key
      const personalVaultKeyArrayBuffer = Uint8Array.from(atob(personalVaultKeyB64), c => c.charCodeAt(0));
      const personalVaultKey = await crypto.subtle.importKey(
        'raw',
        personalVaultKeyArrayBuffer,
        { name: 'AES-GCM' },
        false,
        ['encrypt', 'decrypt']
      );

      // Fetch user's encrypted RSA private key from database
      const userKeyPairRes = await fetch(`/api/users/keypair`);
      if (!userKeyPairRes.ok) {
        throw new Error("Failed to fetch user's key pair");
      }

      // Parse response correctly: { exists: boolean, keyPair: {...} }
      const userKeyPairData = await userKeyPairRes.json();

      if (!userKeyPairData.exists || !userKeyPairData.keyPair) {
        throw new Error(
          "You haven't generated encryption keys yet. " +
          "Please refresh the page to generate keys automatically."
        );
      }

      const {
        encryptedPrivatePkcs8B64,
        encryptedPrivateIVB64,
      } = userKeyPairData.keyPair;

      // Step 1: Unwrap project vault key using RSA private key
      const projectVaultKeyB64 = await unwrapProjectKeyWithRSA(
        rsaWrappedProjectKeyB64,
        encryptedPrivatePkcs8B64,
        encryptedPrivateIVB64,
        personalVaultKey,
        session.user.id
      );

      // Fetch user's KDF salt using authenticated endpoint
      const userCryptoRes = await fetch(`/api/users/me/crypto`);
      if (!userCryptoRes.ok) {
        throw new Error("Failed to fetch user's cryptographic parameters");
      }
      const { kdfSalt } = await userCryptoRes.json();

      // Step 2: Re-wrap project vault key with personal vault key
      const { wrappedProjectKey, wrappedKeyIV } =
        await rewrapProjectKeyWithPersonalKey(
          projectVaultKeyB64,
          personalVaultKey,
          session.user.id,
          projectId,
          kdfSalt
        );

      // Step 3: Send to backend to create UserProjectKey
      const res = await fetch(
        `/api/projects/${projectId}/key-shares/${shareId}/complete`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            wrappedProjectKey,
            wrappedKeyIV,
          }),
        }
      );

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to complete key share");
      }

      return res.json();
    },
    onSuccess: (data, variables) => {
      // Invalidate relevant queries
      queryClient.invalidateQueries({
        queryKey: ["pending-project-key-share", variables.projectId],
      });
      queryClient.invalidateQueries({
        queryKey: ["project-vault-key", variables.projectId],
      });
      queryClient.invalidateQueries({
        queryKey: ["project-members", variables.projectId],
      });
      queryClient.invalidateQueries({
        queryKey: ["secrets", variables.projectId],
      });
      // Invalidate team members list so status updates on Team page
      queryClient.invalidateQueries({
        queryKey: ["team-members"],
      });

      toast.success("Project access granted! You can now view secrets.");
    },
    onError: (error: Error) => {
      console.error("Error completing key share:", error);

      // Map errors to actionable messages
      let userMessage = error.message;

      if (error.message.includes("vault not unlocked")) {
        userMessage =
          "Please unlock your vault first by entering your master password.";
      } else if (error.message.includes("encryption keys")) {
        userMessage =
          "Your encryption keys are incomplete. Please refresh the page to generate them.";
      } else if (error.message.includes("key pair")) {
        userMessage =
          "Your encryption setup is incomplete. Please log out and log back in.";
      } else if (error.message.includes("cryptographic parameters")) {
        userMessage =
          "Failed to load your encryption settings. Please refresh the page and try again.";
      }

      toast.error(userMessage);
    },
  });
}
