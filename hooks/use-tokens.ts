/**
 * API Tokens Hook
 * Manages API tokens for authentication and authorization
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-client";
import { toast } from "sonner";

interface ApiToken {
  id: string;
  name: string;
  tokenPrefix: string;
  permissions: ("READ" | "WRITE" | "ADMIN")[];
  scopeType: "ALL" | "ORGANIZATION" | "PROJECT" | "ENVIRONMENT";
  scopeId: string | null;
  scopeName: string | null;
  expiresAt: string | null;
  lastUsedAt: string | null;
  lastUsedSource: "CLI" | "API" | "INTEGRATION" | null;
  usageCount: number;
  revokedAt: string | null;
  createdAt: string;
  isExpired: boolean;
  isRevoked: boolean;
}

interface TokensResponse {
  tokens: ApiToken[];
  usage: {
    currentCount: number;
    maxTokens: number;
    planName: string;
  };
}

interface CreateTokenParams {
  name: string;
  permissions: ("READ" | "WRITE" | "ADMIN")[];
  scopeType: "ALL" | "ORGANIZATION" | "PROJECT" | "ENVIRONMENT";
  scopeId?: string | null;
  expiresAt?: string | null;
}

interface CreateTokenResponse {
  token: string;
  tokenData: ApiToken;
}

interface RotateTokenParams {
  tokenId: string;
  reason?: "scheduled_rotation" | "suspected_compromise" | "user_requested";
}

interface RotateTokenResponse {
  token: string;
  tokenData: ApiToken;
}

export function useTokens() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();

  // Fetch tokens
  const {
    data: tokensData,
    isLoading,
    error,
  } = useQuery<TokensResponse>({
    queryKey: ["tokens"],
    queryFn: async () => {
      const res = await fetch("/api/tokens");
      if (!res.ok) throw new Error("Failed to fetch tokens");
      return res.json();
    },
    enabled: !!session?.user,
  });

  // Create token mutation
  const createMutation = useMutation<CreateTokenResponse, Error, CreateTokenParams>({
    mutationFn: async (data: CreateTokenParams) => {
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to create token");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tokens"] });
      toast.success("Token created successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Revoke token mutation
  const revokeMutation = useMutation<void, Error, string>({
    mutationFn: async (tokenId: string) => {
      const res = await fetch(`/api/tokens/${tokenId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to revoke token");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tokens"] });
      toast.success("Token revoked successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Rotate token mutation
  const rotateMutation = useMutation<RotateTokenResponse, Error, RotateTokenParams>({
    mutationFn: async (data: RotateTokenParams) => {
      const res = await fetch(`/api/tokens/${data.tokenId}/rotate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: data.reason,
        }),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to rotate token");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tokens"] });
      toast.success("Token rotated successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Restore token mutation
  const restoreMutation = useMutation<void, Error, string>({
    mutationFn: async (tokenId: string) => {
      const res = await fetch(`/api/tokens/${tokenId}/restore`, {
        method: "PATCH",
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to restore token");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tokens"] });
      toast.success("Token restored successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  return {
    tokens: tokensData?.tokens || [],
    usage: tokensData?.usage || null,
    isLoading,
    error,
    createToken: createMutation.mutate,
    isCreating: createMutation.isPending,
    revokeToken: revokeMutation.mutate,
    isRevoking: revokeMutation.isPending,
    rotateToken: rotateMutation.mutate,
    rotateTokenAsync: rotateMutation.mutateAsync,
    isRotating: rotateMutation.isPending,
    restoreToken: restoreMutation.mutate,
    isRestoring: restoreMutation.isPending,
  };
}
