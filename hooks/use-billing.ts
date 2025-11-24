/**
 * Hook to fetch and manage user's billing/plan information
 */

import { useQuery } from "@tanstack/react-query";
import type { PlanType } from "@/lib/generated/prisma";

export interface BillingData {
  plan: PlanType;
  limits: {
    maxOrgs: number;
    maxProjects: number;
    maxSecrets: number;
    maxMembers: number;
    auditRetentionDays: number;
  };
  usage: {
    organizations: { current: number; max: number };
    projects: { current: number; max: number };
    secrets: { current: number; max: number };
  };
  subscription: {
    plan: PlanType;
    seats: number;
    status: string | null;
    subscriptionStartedAt: string | null;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    hasTeamPlan: boolean;
  };
  trial: {
    isActive: boolean;
    daysRemaining: number;
    startsAt: string | null;
    endsAt: string | null;
  };
}

export function useBilling() {
  const { data, isLoading, error, refetch } = useQuery<BillingData>({
    queryKey: ["billing-usage"],
    queryFn: async () => {
      const res = await fetch("/api/billing/usage");
      if (!res.ok) throw new Error("Failed to fetch billing data");
      return res.json();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnWindowFocus: false,
  });

  const plan = data?.subscription?.plan || data?.plan || "FREE";
  const hasTeamPlan = data?.subscription?.hasTeamPlan || false;
  const isFreePlan = plan === "FREE";
  const isOnTrial = data?.trial?.isActive || false;

  return {
    data,
    isLoading,
    error,
    refetch,
    // Convenience properties
    plan: plan as PlanType,
    hasTeamPlan,
    isFreePlan,
    isOnTrial,
    isPaidPlan: !isFreePlan && !isOnTrial,
    subscriptionStatus: data?.subscription?.status || null,
  };
}
