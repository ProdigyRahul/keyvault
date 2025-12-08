/**
 * API Token Plan-Based Limits
 *
 * Defines and enforces token limits based on user's subscription plan.
 */

import prisma from "@/lib/db";
import type { PlanType, TokenScopeType, TokenPermission } from "@/lib/generated/prisma";
import { getEffectivePlan } from "./limits";

/**
 * Token limits configuration per plan
 */
export interface TokenPlanLimits {
  maxTokens: number;
  allowedScopes: TokenScopeType[];
  allowNonExpiring: boolean;
  maxExpirationDays: number | null; // null = no limit
  allowAdminPermission: boolean;
}

/**
 * Token limits by plan type
 */
export const TOKEN_LIMITS: Record<PlanType, TokenPlanLimits> = {
  FREE: {
    maxTokens: 2,
    allowedScopes: ["PROJECT", "ENVIRONMENT"],
    allowNonExpiring: false,
    maxExpirationDays: 90,
    allowAdminPermission: false,
  },
  PRO: {
    maxTokens: 10,
    allowedScopes: ["ALL", "ORGANIZATION", "PROJECT", "ENVIRONMENT"],
    allowNonExpiring: true,
    maxExpirationDays: null,
    allowAdminPermission: true,
  },
  TEAM: {
    maxTokens: 50,
    allowedScopes: ["ALL", "ORGANIZATION", "PROJECT", "ENVIRONMENT"],
    allowNonExpiring: true,
    maxExpirationDays: null,
    allowAdminPermission: true,
  },
  TEAM_PLUS: {
    maxTokens: 100,
    allowedScopes: ["ALL", "ORGANIZATION", "PROJECT", "ENVIRONMENT"],
    allowNonExpiring: true,
    maxExpirationDays: null,
    allowAdminPermission: true,
  },
  ENTERPRISE: {
    maxTokens: Infinity,
    allowedScopes: ["ALL", "ORGANIZATION", "PROJECT", "ENVIRONMENT"],
    allowNonExpiring: true,
    maxExpirationDays: null,
    allowAdminPermission: true,
  },
};

/**
 * Get token limits for a plan
 */
export function getTokenLimits(plan: PlanType): TokenPlanLimits {
  return TOKEN_LIMITS[plan];
}

/**
 * Token creation validation parameters
 */
export interface TokenCreationParams {
  scopeType: TokenScopeType;
  permissions: TokenPermission[];
  expiresAt: Date | null;
}

/**
 * Token validation result
 */
export interface TokenValidationResult {
  valid: boolean;
  error?: string;
  code?: "token_limit_exceeded" | "scope_not_allowed" | "non_expiring_not_allowed" | "admin_not_allowed" | "expiration_too_long";
}

/**
 * Validate token creation against plan limits
 */
export async function validateTokenCreation(
  userId: string,
  params: TokenCreationParams
): Promise<TokenValidationResult> {
  // Get user's plan
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { currentPlan: true },
  });

  if (!user) {
    return { valid: false, error: "User not found" };
  }

  const plan = getEffectivePlan(user);
  const limits = getTokenLimits(plan);

  // Check token count
  const existingTokenCount = await prisma.apiToken.count({
    where: {
      userId,
      revokedAt: null // Only count active tokens
    },
  });

  if (existingTokenCount >= limits.maxTokens) {
    return {
      valid: false,
      error: `Your ${plan} plan allows up to ${limits.maxTokens} API token(s). Revoke unused tokens or upgrade your plan.`,
      code: "token_limit_exceeded",
    };
  }

  // Check scope restriction
  if (!limits.allowedScopes.includes(params.scopeType)) {
    return {
      valid: false,
      error: `${params.scopeType} scope is not available on the ${plan} plan. Available scopes: ${limits.allowedScopes.join(", ")}.`,
      code: "scope_not_allowed",
    };
  }

  // Check non-expiring restriction
  if (!params.expiresAt && !limits.allowNonExpiring) {
    return {
      valid: false,
      error: `Non-expiring tokens are not available on the ${plan} plan. Maximum expiration: ${limits.maxExpirationDays} days.`,
      code: "non_expiring_not_allowed",
    };
  }

  // Check expiration duration
  if (params.expiresAt && limits.maxExpirationDays !== null) {
    const maxDate = new Date();
    maxDate.setDate(maxDate.getDate() + limits.maxExpirationDays);

    if (params.expiresAt > maxDate) {
      return {
        valid: false,
        error: `Token expiration exceeds the maximum of ${limits.maxExpirationDays} days for the ${plan} plan.`,
        code: "expiration_too_long",
      };
    }
  }

  // Check ADMIN permission restriction
  if (params.permissions.includes("ADMIN") && !limits.allowAdminPermission) {
    return {
      valid: false,
      error: `ADMIN permission is not available on the ${plan} plan. Upgrade to use ADMIN tokens.`,
      code: "admin_not_allowed",
    };
  }

  return { valid: true };
}

/**
 * Get current token usage for a user
 */
export async function getTokenUsage(userId: string): Promise<{
  currentCount: number;
  maxTokens: number;
  planName: string;
}> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { currentPlan: true },
  });

  if (!user) {
    return { currentCount: 0, maxTokens: 0, planName: "FREE" };
  }

  const plan = getEffectivePlan(user);
  const limits = getTokenLimits(plan);

  const currentCount = await prisma.apiToken.count({
    where: { userId, revokedAt: null },
  });

  return {
    currentCount,
    maxTokens: limits.maxTokens === Infinity ? -1 : limits.maxTokens, // -1 indicates unlimited
    planName: plan,
  };
}

/**
 * Check if user can create a token (simple boolean check)
 */
export async function canCreateToken(userId: string): Promise<boolean> {
  const usage = await getTokenUsage(userId);
  return usage.maxTokens === -1 || usage.currentCount < usage.maxTokens;
}
