"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import { useSession } from "@/lib/auth-client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, usePathname } from "next/navigation";
import { isVaultUnlocked } from "@/lib/vault/session";
import { toast } from "sonner";
import { useOrgVaultKeySync, syncOrgVaultKey } from "@/hooks/use-org-vault-key-sync";

interface Organization {
  id: string;
  name: string;
  ownerId: string;
  role: string;
  projectCount: number;
  memberCount: number;
  _count?: {
    projects: number;
    members: number;
  };
}

interface OrganizationContextType {
  currentOrganization: Organization | null;
  currentOrgId: string | null;
  organizations: Organization[];
  isLoading: boolean;
  switchOrganization: (orgId: string) => Promise<void>;
  isSwitchingOrg: boolean;
}

const OrganizationContext = createContext<OrganizationContextType | undefined>(
  undefined
);

export function OrganizationProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const [currentOrgId, setCurrentOrgId] = useState<string | null>(null);
  const [isSwitchingOrg, setIsSwitchingOrg] = useState(false);

  // Fetch user's organizations
  const { data, isLoading } = useQuery<{ organizations: Organization[] }>({
    queryKey: ["organizations"],
    queryFn: async () => {
      const res = await fetch("/api/organizations");
      if (!res.ok) throw new Error("Failed to fetch organizations");
      return res.json();
    },
  });

  const organizations = data?.organizations || [];
  const currentOrganization =
    organizations.find((org) => org.id === currentOrgId) || organizations[0] || null;

  // Automatically sync missing org vault keys into sessionStorage
  // This ensures that if a user joins a new org mid-session, they can access projects immediately
  const orgIds = organizations.map(org => org.id);
  useOrgVaultKeySync(orgIds, session?.user?.id);

  const setActiveOrg = (orgId: string | null) => {
    setCurrentOrgId(orgId);

    if (typeof window === "undefined") return;

    const storageKey = "keyvault-current-org-id";
    if (orgId) {
      sessionStorage.setItem(storageKey, orgId);
    } else {
      sessionStorage.removeItem(storageKey);
    }
  };

  // Note: Org vault removed - now using per-project user vault keys

  // Switch organization (update context and refetch queries)
  const switchOrganization = useCallback(async (orgId: string): Promise<void> => {
    setIsSwitchingOrg(true);

    try {
      // Update active organization immediately so React Query keys react to it
      setActiveOrg(orgId);

      // Sync org vault key immediately for better UX
      // This ensures projects in the new org are accessible right away

      if (session?.user?.id) {
        try {
          await syncOrgVaultKey(orgId, session.user.id);
        } catch (error) {
          console.error("[OrganizationContext] Failed to sync org vault key:", {
            orgId,
            userId: session.user.id,
            error: error instanceof Error ? error.message : String(error),
          });
          toast.error("Failed to sync organization keys. Some data may be unavailable.");
          // Don't rethrow - allow org switch to continue
        }
      }

      // CRITICAL FIX: Refetch organizations BEFORE invalidating other queries
      // This ensures the sidebar shows the correct org immediately
      await queryClient.refetchQueries({
        queryKey: ["organizations"],
      });

      // Explicitly invalidate all org-scoped queries to prevent stale data
      // This ensures cached data from the previous org doesn't cause issues
      await queryClient.invalidateQueries({
        predicate: (query) => {
          // Invalidate queries that might be org-scoped
          const key = query.queryKey[0];
          return (
            key === "projects" ||
            key === "project" ||
            key === "secrets" ||
            key === "project-members" ||
            key === "team-members" ||
            key === "project-vault-key" ||
            key === "environment-members" ||
            key === "invitations"
          );
        },
      });

      // Small delay to ensure queries are invalidated before user interaction
      await new Promise(resolve => setTimeout(resolve, 100));

      // Navigate away from project page AFTER invalidation (prevents stale data)
      const isOnProjectPage = pathname.startsWith('/dashboard/projects/');

      if (isOnProjectPage) {
        router.push('/dashboard');
      }

      toast.success("Organization switched successfully");
    } finally {
      // Always clear loading state, even if error occurs
      setIsSwitchingOrg(false);
    }
  }, [session?.user?.id, queryClient, pathname, router]);

  // Set the first/default org on initial load
  useEffect(() => {
    if (!session?.user?.id) return;
    if (organizations.length === 0) return;
    if (currentOrgId) return;

    // Prefer previously selected org from sessionStorage when available
    let initialOrgId: string | null = null;

    if (typeof window !== "undefined") {
      const storedOrgId = sessionStorage.getItem("keyvault-current-org-id");
      if (storedOrgId && organizations.some((org) => org.id === storedOrgId)) {
        initialOrgId = storedOrgId;
      }
    }

    if (!initialOrgId) {
      initialOrgId = organizations[0]?.id ?? null;
    }

    if (!initialOrgId) return;

    setActiveOrg(initialOrgId);
  }, [organizations, currentOrgId, session?.user?.id]);

  return (
    <OrganizationContext.Provider
      value={{
        currentOrganization,
        currentOrgId,
        organizations,
        isLoading,
        switchOrganization,
        isSwitchingOrg,
      }}
    >
      {children}
    </OrganizationContext.Provider>
  );
}

export function useOrganization() {
  const context = useContext(OrganizationContext);
  if (context === undefined) {
    throw new Error(
      "useOrganization must be used within an OrganizationProvider"
    );
  }
  return context;
}
