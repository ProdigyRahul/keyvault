/**
 * Team Members Hook
 * Manages organization members
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-client";
import { toast } from "sonner";

interface TeamMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  image?: string;
  role: string;
  invitedById?: string;
  invitedAt?: string;
  joinedAt?: string;
  hasPendingProjectKeyShare: boolean;
  hasProjectAccess: boolean;
  hasKeypair: boolean;
  createdAt: string;
}

export function useTeamMembers(orgId?: string) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();

  // Fetch members
  const {
    data: membersData,
    isLoading,
    error,
  } = useQuery<{ members: TeamMember[] }>({
    queryKey: ["team-members", orgId],
    queryFn: async () => {
      if (!orgId) return { members: [] };
      const res = await fetch(`/api/organizations/${orgId}/members`);
      if (!res.ok) throw new Error("Failed to fetch members");
      return res.json();
    },
    enabled: !!orgId && !!session?.user,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      // Poll every 3 seconds while any members are processing
      const hasPendingMembers = query.state.data?.members?.some(
        (m) => m.hasPendingProjectKeyShare
      );
      return hasPendingMembers ? 3000 : false;
    },
  });

  // Change role mutation
  const changeRoleMutation = useMutation({
    mutationFn: async (data: {
      orgId: string;
      userId: string;
      role: string;
    }) => {
      const res = await fetch(
        `/api/organizations/${data.orgId}/members/${data.userId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: data.role }),
        }
      );

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to change role");
      }

      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["team-members", variables.orgId],
      });
      toast.success("Role updated successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Remove member mutation
  const removeMutation = useMutation({
    mutationFn: async (data: { orgId: string; userId: string }) => {
      const res = await fetch(
        `/api/organizations/${data.orgId}/members/${data.userId}`,
        { method: "DELETE" }
      );

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to remove member");
      }

      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["team-members", variables.orgId],
      });
      toast.success("Member removed successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Leave organization mutation
  const leaveMutation = useMutation({
    mutationFn: async (orgId: string) => {
      const res = await fetch(`/api/organizations/${orgId}/members/me/leave`, {
        method: "POST",
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to leave organization");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      queryClient.invalidateQueries({ queryKey: ["team-members"] });
      toast.success("You have left the organization");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  return {
    members: membersData?.members || [],
    isLoading,
    error,
    changeRole: changeRoleMutation.mutate,
    isChangingRole: changeRoleMutation.isPending,
    removeMember: removeMutation.mutate,
    isRemoving: removeMutation.isPending,
    leaveOrganization: leaveMutation.mutate,
    isLeaving: leaveMutation.isPending,
  };
}
