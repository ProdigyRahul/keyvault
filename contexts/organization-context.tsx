"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { useSession } from "@/lib/auth-client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { isVaultUnlocked } from "@/lib/vault/session";
import { unwrapOrgVaultKey } from "@/lib/organizations/crypto";
import { toast } from "sonner";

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
  isUnlocking: boolean;
}

const OrganizationContext = createContext<OrganizationContextType | undefined>(
  undefined
);

export function OrganizationProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [currentOrgId, setCurrentOrgId] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);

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

  // Unlock org vault key by unwrapping it
  const unlockOrgVaultKey = async (orgId: string): Promise<void> => {
    if (!session?.user?.id) {
      toast.error("User session not found");
      throw new Error("User session not found");
    }

    // Check if vault is unlocked first - don't show error if not
    // The unlock modal will handle prompting the user
    if (!isVaultUnlocked()) {
      return;
    }

    setIsUnlocking(true);
    try {
      // Get personal vault key from sessionStorage
      const personalVaultKey = sessionStorage.getItem("keyvault-vault-key");

      if (!personalVaultKey) {
        // Silently return - user will unlock vault on first login
        return;
      }

      // Fetch organization with wrapped vault key
      const orgRes = await fetch(`/api/organizations/${orgId}`);
      if (!orgRes.ok) {
        throw new Error("Failed to fetch organization vault key");
      }
      const orgData = await orgRes.json();

      // Check if vault key is available (may be null for newly invited users)
      if (!orgData.vaultKey || !orgData.vaultKey.wrappedVaultKey) {
        console.log("Organization vault key not yet available, skipping unlock");
        return;
      }

      // Unwrap org vault key
      const orgVaultKey = await unwrapOrgVaultKey(
        orgData.vaultKey.wrappedVaultKey,
        orgData.vaultKey.wrappedKeyIV,
        personalVaultKey,
        session.user.id
      );

      // Store org vault key in sessionStorage
      sessionStorage.setItem(`keyvault-org-vault-key-${orgId}`, orgVaultKey);
    } catch (error) {
      console.error("Error unlocking org vault:", error);
      toast.error("Failed to unlock organization vault");
      throw error;
    } finally {
      setIsUnlocking(false);
    }
  };

  // Switch organization (unlock new org vault and invalidate caches)
  const switchOrganization = async (orgId: string): Promise<void> => {
    const previousOrgId = currentOrgId;

    // Update active organization immediately so React Query keys react to it
    setActiveOrg(orgId);

    try {
      await unlockOrgVaultKey(orgId);
    } catch (error) {
      console.error("Failed to switch organization:", error);

      // Revert org selection if unlock fails
      setActiveOrg(previousOrgId ?? null);
      return;
    }

    // Rely on orgId in query keys (e.g. ["projects", currentOrgId]) to refetch.
    // If additional org-scoped queries are introduced, they should also
    // include orgId in their queryKey.

    toast.success("Organization switched successfully");
  };

  // Unlock the first/default org on initial load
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

    // Only attempt to unlock if the personal vault is already unlocked
    if (isVaultUnlocked()) {
      unlockOrgVaultKey(initialOrgId).catch((error) => {
        console.error("Failed to unlock default organization:", error);
      });
    }
  }, [organizations, currentOrgId, session?.user?.id]);

  // Dev-only diagnostics to help debug org switching behaviour
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;

    console.log("[OrganizationProvider] currentOrgId:", currentOrgId);
    console.log(
      "[OrganizationProvider] currentOrganization:",
      currentOrganization?.id,
      currentOrganization?.name
    );
  }, [currentOrgId, currentOrganization]);

  return (
    <OrganizationContext.Provider
      value={{
        currentOrganization,
        currentOrgId,
        organizations,
        isLoading,
        switchOrganization,
        isUnlocking,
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
