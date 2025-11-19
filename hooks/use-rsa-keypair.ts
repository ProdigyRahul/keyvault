/**
 * RSA Keypair Hook
 * Manages user's RSA keypair for zero-knowledge key sharing
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-client";
import { generateAndEncryptRSAKeyPair } from "@/lib/crypto/rsa";
import { toast } from "sonner";

interface KeyPair {
  id: string;
  algorithm: string;
  publicKeySpkiB64: string;
  encryptedPrivatePkcs8B64: string;
  encryptedPrivateIVB64: string;
  createdAt: string;
}

export function useRSAKeyPair() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();

  // Fetch keypair
  const {
    data: keypairData,
    isLoading,
    error,
  } = useQuery<{ exists: boolean; keyPair?: KeyPair }>({
    queryKey: ["keypair"],
    queryFn: async () => {
      const res = await fetch("/api/users/keypair");
      if (!res.ok) throw new Error("Failed to fetch keypair");
      return res.json();
    },
    enabled: !!session?.user,
  });

  // Generate keypair mutation
  const generateMutation = useMutation({
    mutationFn: async () => {
      if (!session?.user?.id) {
        throw new Error("User session not found");
      }

      // Get personal vault key from sessionStorage
      const personalVaultKeyB64 = sessionStorage.getItem("keyvault-vault-key");
      if (!personalVaultKeyB64) {
        throw new Error("Personal vault key not found. Please unlock your vault.");
      }

      // Import personal vault key
      const personalVaultKeyBuffer = Uint8Array.from(atob(personalVaultKeyB64), (c) =>
        c.charCodeAt(0)
      );
      const personalVaultKey = await crypto.subtle.importKey(
        "raw",
        personalVaultKeyBuffer,
        { name: "AES-GCM" },
        false,
        ["encrypt", "decrypt"]
      );

      // Generate RSA keypair
      const { publicKeySpkiB64, encryptedPrivatePkcs8B64, encryptedPrivateIVB64 } =
        await generateAndEncryptRSAKeyPair(session.user.id, personalVaultKey);

      // Save to server
      const res = await fetch("/api/users/keypair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicKeySpkiB64,
          encryptedPrivatePkcs8B64,
          encryptedPrivateIVB64,
        }),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to save keypair");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["keypair"] });
      toast.success("Encryption keys generated successfully");
    },
    onError: (error: Error) => {
      console.error("Generate keypair error:", error);
      toast.error(error.message);
    },
  });

  return {
    keypair: keypairData?.keyPair,
    hasKeypair: keypairData?.exists ?? false,
    isLoading,
    error,
    generateKeypair: generateMutation.mutate,
    isGenerating: generateMutation.isPending,
  };
}
