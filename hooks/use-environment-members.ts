import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export type EnvironmentRole = "MEMBER" | "VIEWER";

export interface EnvironmentMember {
  id: string;
  userId: string;
  environmentId: string;
  role: EnvironmentRole;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  };
}

export interface EnvironmentMembersResponse {
  members: EnvironmentMember[];
  environmentId: string;
  environmentName: string;
}

export function useEnvironmentMembers(environmentId: string | null) {
  return useQuery<EnvironmentMembersResponse>({
    queryKey: ["environment-members", environmentId],
    queryFn: async () => {
      if (!environmentId) throw new Error("Environment ID is required");
      const res = await fetch(`/api/environments/${environmentId}/members`);
      if (!res.ok) {
        const error = await res.json();
        throw new Error(
          error.error || "Failed to fetch environment members"
        );
      }
      return res.json();
    },
    enabled: !!environmentId,
  });
}

export function useAddEnvironmentMember(environmentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      userId,
      role,
    }: {
      userId: string;
      role: EnvironmentRole;
    }) => {
      const res = await fetch(`/api/environments/${environmentId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role }),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(
          error.error || "Failed to add member to environment"
        );
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["environment-members", environmentId],
      });
      toast.success("Member added to environment successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useUpdateEnvironmentMemberRole(environmentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      userId,
      role,
    }: {
      userId: string;
      role: EnvironmentRole;
    }) => {
      const res = await fetch(
        `/api/environments/${environmentId}/members/${userId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role }),
        }
      );

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to update member role");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["environment-members", environmentId],
      });
      toast.success("Member role updated successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useRemoveEnvironmentMember(environmentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      const res = await fetch(
        `/api/environments/${environmentId}/members/${userId}`,
        {
          method: "DELETE",
        }
      );

      if (!res.ok) {
        const error = await res.json();
        throw new Error(
          error.error || "Failed to remove member from environment"
        );
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["environment-members", environmentId],
      });
      toast.success("Member removed from environment successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}
