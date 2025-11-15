"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useSession } from "@/lib/auth-client";
import { useQuery } from "@tanstack/react-query";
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

      // Unwrap org vault key
      const orgVaultKey = await unwrapOrgVaultKey(
        orgData.vaultKey.wrappedVaultKey,
        orgData.vaultKey.wrappedKeyIV,
        personalVaultKey,
        session.user.id
      );

      // Store org vault key in sessionStorage
      sessionStorage.setItem(`keyvault-org-vault-key-${orgId}`, orgVaultKey);

      // Update current org
      setCurrentOrgId(orgId);
    } catch (error) {
      console.error("Error unlocking org vault:", error);
      toast.error("Failed to unlock organization vault");
      throw error;
    } finally {
      setIsUnlocking(false);
    }
  };

  // Switch organization (unlock new org vault)
  const switchOrganization = async (orgId: string): Promise<void> => {
    await unlockOrgVaultKey(orgId);
  };

  // Unlock the first/default org on initial load
  useEffect(() => {
    if (organizations.length > 0 && !currentOrgId && session?.user?.id) {
      // Only unlock if vault is already unlocked
      if (isVaultUnlocked()) {
        const firstOrg = organizations[0];
        unlockOrgVaultKey(firstOrg.id).catch((error) => {
          console.error("Failed to unlock default organization:", error);
        });
      }
    }
  }, [organizations, currentOrgId, session?.user?.id]);

  return (
    <OrganizationContext.Provider
      value={{
        currentOrganization,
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
