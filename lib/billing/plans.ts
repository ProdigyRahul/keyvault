/**
 * Billing Plans Configuration
 *
 * Option B Pricing (Ultra-Cheap):
 * - Free: $0 - 1 org, 3 projects, 50 secrets, 1 user
 * - Pro: $3/mo or $29/yr - 3 orgs, unlimited projects/secrets, up to 3 users
 * - Team: $9/mo or $79/yr - 5 orgs, unlimited, up to 10 users
 * - Team+: $19/mo or $149/yr - 10 orgs, unlimited, up to 25 users
 */

import type { PlanType } from "@/lib/generated/prisma";

export interface PlanLimits {
  maxOrgs: number;
  maxProjects: number;
  maxSecrets: number;
  maxMembers: number;
  auditRetentionDays: number;
  hasProjectPermissions: boolean;
  hasEnvironmentPermissions: boolean;
  hasApiAccess: boolean;
  hasPrioritySupport: boolean;
}

export interface PlanConfig {
  id: PlanType;
  name: string;
  description: string;
  monthlyPrice: number; // in cents
  yearlyPrice: number; // in cents
  limits: PlanLimits;
  productSlugs: {
    monthly?: string;
    yearly?: string;
  };
  popular?: boolean;
}

export const PLAN_LIMITS: Record<PlanType, PlanLimits> = {
  FREE: {
    maxOrgs: 1,
    maxProjects: 3,
    maxSecrets: 50,
    maxMembers: 1,
    auditRetentionDays: 7,
    hasProjectPermissions: false,
    hasEnvironmentPermissions: false,
    hasApiAccess: false,
    hasPrioritySupport: false,
  },
  PRO: {
    maxOrgs: 3,
    maxProjects: Infinity,
    maxSecrets: Infinity,
    maxMembers: 3,
    auditRetentionDays: 90,
    hasProjectPermissions: true,
    hasEnvironmentPermissions: true,
    hasApiAccess: true,
    hasPrioritySupport: true,
  },
  TEAM: {
    maxOrgs: 5,
    maxProjects: Infinity,
    maxSecrets: Infinity,
    maxMembers: 10,
    auditRetentionDays: 365,
    hasProjectPermissions: true,
    hasEnvironmentPermissions: true,
    hasApiAccess: true,
    hasPrioritySupport: true,
  },
  TEAM_PLUS: {
    maxOrgs: 10,
    maxProjects: Infinity,
    maxSecrets: Infinity,
    maxMembers: 25,
    auditRetentionDays: 365,
    hasProjectPermissions: true,
    hasEnvironmentPermissions: true,
    hasApiAccess: true,
    hasPrioritySupport: true,
  },
  ENTERPRISE: {
    maxOrgs: Infinity,
    maxProjects: Infinity,
    maxSecrets: Infinity,
    maxMembers: Infinity,
    auditRetentionDays: Infinity,
    hasProjectPermissions: true,
    hasEnvironmentPermissions: true,
    hasApiAccess: true,
    hasPrioritySupport: true,
  },
};

export const PLANS: PlanConfig[] = [
  {
    id: "FREE",
    name: "Free",
    description: "For individuals getting started",
    monthlyPrice: 0,
    yearlyPrice: 0,
    limits: PLAN_LIMITS.FREE,
    productSlugs: {},
  },
  {
    id: "PRO",
    name: "Pro",
    description: "For developers and small teams",
    monthlyPrice: 300, // $3.00
    yearlyPrice: 2900, // $29.00 (~20% off)
    limits: PLAN_LIMITS.PRO,
    productSlugs: {
      monthly: "pro-monthly",
      yearly: "pro-yearly",
    },
  },
  {
    id: "TEAM",
    name: "Team",
    description: "For small teams up to 10 members",
    monthlyPrice: 900, // $9.00
    yearlyPrice: 7900, // $79.00 (~27% off)
    limits: PLAN_LIMITS.TEAM,
    productSlugs: {
      monthly: "team-monthly",
      yearly: "team-yearly",
    },
    popular: true,
  },
  {
    id: "TEAM_PLUS",
    name: "Team+",
    description: "For growing teams up to 25 members",
    monthlyPrice: 1900, // $19.00
    yearlyPrice: 14900, // $149.00 (~35% off)
    limits: PLAN_LIMITS.TEAM_PLUS,
    productSlugs: {
      monthly: "team-plus-monthly",
      yearly: "team-plus-yearly",
    },
  },
];

export function getPlanConfig(planType: PlanType): PlanConfig | undefined {
  return PLANS.find((p) => p.id === planType);
}

export function getPlanLimits(planType: PlanType): PlanLimits {
  return PLAN_LIMITS[planType] || PLAN_LIMITS.FREE;
}

export function formatPrice(cents: number): string {
  if (cents === 0) return "Free";
  return `$${(cents / 100).toFixed(0)}`;
}

// Trial period configuration (used at checkout time)
export const TRIAL_PERIOD_DAYS = 14;

export interface TrialState {
  isOnTrial: boolean;
  trialEndsAt: Date | null;
  daysRemaining: number;
}

/**
 * Get the trial state for a user with DodoPayments native trials.
 * Trial is a subscription state, not a separate plan type.
 * Users on trial are PRO with trialEndsAt set.
 */
export function getTrialState(user: {
  trialEndsAt: Date | null;
  subscriptionStatus: string | null;
  currentPlan: PlanType;
}): TrialState {
  // No trial if not active subscription, no trial end date, or FREE plan
  if (
    user.subscriptionStatus !== 'ACTIVE' ||
    !user.trialEndsAt ||
    user.currentPlan === 'FREE'
  ) {
    return { isOnTrial: false, trialEndsAt: null, daysRemaining: 0 };
  }

  const now = new Date();
  const trialEndsAt = new Date(user.trialEndsAt);
  const isOnTrial = now < trialEndsAt;
  const daysRemaining = isOnTrial
    ? Math.ceil((trialEndsAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    : 0;

  return { isOnTrial, trialEndsAt: isOnTrial ? trialEndsAt : null, daysRemaining };
}

/**
 * @deprecated Use getTrialState() instead for DodoPayments native trials
 */
export function isTrialActive(trialEndsAt: Date | null): boolean {
  if (!trialEndsAt) return false;
  return new Date() < trialEndsAt;
}

/**
 * @deprecated Use getTrialState() instead for DodoPayments native trials
 */
export function getTrialDaysRemaining(trialEndsAt: Date | null): number {
  if (!trialEndsAt) return 0;
  const now = new Date();
  const diff = trialEndsAt.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

// Plan hierarchy for upgrade/downgrade logic
export const PLAN_HIERARCHY: PlanType[] = [
  "FREE",
  "PRO",
  "TEAM",
  "TEAM_PLUS",
  "ENTERPRISE",
];

export function canUpgrade(currentPlan: PlanType, targetPlan: PlanType): boolean {
  const currentIndex = PLAN_HIERARCHY.indexOf(currentPlan);
  const targetIndex = PLAN_HIERARCHY.indexOf(targetPlan);
  return targetIndex > currentIndex;
}

export function canDowngrade(currentPlan: PlanType, targetPlan: PlanType): boolean {
  const currentIndex = PLAN_HIERARCHY.indexOf(currentPlan);
  const targetIndex = PLAN_HIERARCHY.indexOf(targetPlan);
  return targetIndex < currentIndex;
}

/**
 * Check if a plan has team features (multiple members, team management)
 */
export function hasTeamFeatures(planType: PlanType): boolean {
  return (
    planType === "PRO" ||
    planType === "TEAM" ||
    planType === "TEAM_PLUS" ||
    planType === "ENTERPRISE"
  );
}

/**
 * Check if a plan is a paid plan (not free or trial)
 */
export function isPaidPlan(planType: PlanType): boolean {
  return planType === "PRO" || planType === "TEAM" || planType === "TEAM_PLUS" || planType === "ENTERPRISE";
}

/**
 * Plans that allow team features
 */
export const TEAM_PLANS: PlanType[] = ["PRO", "TEAM", "TEAM_PLUS", "ENTERPRISE"];

/**
 * Display names for plans (user-friendly)
 */
export const PLAN_DISPLAY_NAMES: Record<PlanType, string> = {
  FREE: "Free",
  PRO: "Pro",
  TEAM: "Team",
  TEAM_PLUS: "Team+",
  ENTERPRISE: "Enterprise",
};

/**
 * Get user-friendly display name for a plan
 */
export function getPlanDisplayName(planType: PlanType): string {
  return PLAN_DISPLAY_NAMES[planType] || planType;
}
