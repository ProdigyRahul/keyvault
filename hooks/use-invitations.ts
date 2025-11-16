/**
 * Invitations Hook
 * Manages organization invitations
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-client";
import { toast } from "sonner";

interface Invitation {
  id: string;
  organizationId: string;
  inviterUserId: string;
  inviteeEmail: string;
  role: string;
  token: string;
  code?: string;
  status: string;
  expiresAt: string;
  invitedById?: string;
  acceptedAt?: string;
  declinedAt?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt: string;
  organization?: {
    id: string;
    name: string;
  };
  invitedBy?: {
    id: string;
    name: string;
    email: string;
    image?: string;
  };
}

export function useInvitations(orgId?: string) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();

  // Fetch org invitations (for admins)
  const {
    data: invitationsData,
    isLoading,
    error,
  } = useQuery<{ invitations: Invitation[] }>({
    queryKey: ["invitations", orgId],
    queryFn: async () => {
      if (!orgId) return { invitations: [] };
      const res = await fetch(`/api/organizations/${orgId}/invites`);
      if (!res.ok) throw new Error("Failed to fetch invitations");
      return res.json();
    },
    enabled: !!orgId && !!session?.user,
  });

  // Fetch my pending invitations (for header indicator)
  const {
    data: myInvitationsData,
    isLoading: isLoadingMyInvitations,
  } = useQuery<{ invitations: Invitation[] }>({
    queryKey: ["my-invitations"],
    queryFn: async () => {
      const res = await fetch("/api/invites?me=1");
      if (!res.ok) throw new Error("Failed to fetch invitations");
      return res.json();
    },
    enabled: !!session?.user,
    refetchInterval: 30000, // Poll every 30 seconds for new invites
  });

  // Create invitation mutation
  const createMutation = useMutation({
    mutationFn: async (data: { orgId: string; inviteeEmail: string; role: string }) => {
      const res = await fetch(`/api/organizations/${data.orgId}/invites`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteeEmail: data.inviteeEmail,
          role: data.role,
        }),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to send invitation");
      }

      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["invitations", variables.orgId] });
      toast.success("Invitation sent successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Resend invitation mutation
  const resendMutation = useMutation({
    mutationFn: async (data: { orgId: string; inviteId: string }) => {
      const res = await fetch(
        `/api/organizations/${data.orgId}/invites/${data.inviteId}/resend`,
        { method: "POST" }
      );

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to resend invitation");
      }

      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["invitations", variables.orgId] });
      toast.success("Invitation resent successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Cancel invitation mutation
  const cancelMutation = useMutation({
    mutationFn: async (data: { orgId: string; inviteId: string }) => {
      const res = await fetch(
        `/api/organizations/${data.orgId}/invites/${data.inviteId}/cancel`,
        { method: "POST" }
      );

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to cancel invitation");
      }

      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["invitations", variables.orgId] });
      toast.success("Invitation cancelled");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Accept invitation mutation
  const acceptMutation = useMutation({
    mutationFn: async (token: string) => {
      const res = await fetch(`/api/invites/${token}`, { method: "POST" });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to accept invitation");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-invitations"] });
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("Invitation accepted! An admin will complete key sharing shortly.");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Decline invitation mutation
  const declineMutation = useMutation({
    mutationFn: async (token: string) => {
      const res = await fetch(`/api/invites/${token}/decline`, { method: "POST" });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to decline invitation");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-invitations"] });
      toast.success("Invitation declined");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  return {
    invitations: invitationsData?.invitations || [],
    myInvitations: myInvitationsData?.invitations || [],
    isLoading,
    isLoadingMyInvitations,
    error,
    createInvitation: createMutation.mutate,
    isCreating: createMutation.isPending,
    resendInvitation: resendMutation.mutate,
    isResending: resendMutation.isPending,
    cancelInvitation: cancelMutation.mutate,
    isCancelling: cancelMutation.isPending,
    acceptInvitation: acceptMutation.mutate,
    isAccepting: acceptMutation.isPending,
    declineInvitation: declineMutation.mutate,
    isDeclining: declineMutation.isPending,
  };
}
