/**
 * Hook to get current organization from context
 */

import { useOrganization } from "@/contexts/organization-context";

export function useCurrentOrg() {
  const { currentOrganization, isLoading } = useOrganization();

  return {
    currentOrg: currentOrganization,
    isLoading,
  };
}
