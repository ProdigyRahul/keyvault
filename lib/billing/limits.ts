/**
 * Billing Limits Enforcement
 *
 * Provides functions to check if a user can perform actions based on their plan limits.
 */

import prisma from "@/lib/db";
import type { PlanType } from "@/lib/generated/prisma";
import { getPlanLimits } from "./plans";

export interface LimitCheckResult {
  allowed: boolean;
  reason?: string;
  currentCount?: number;
  maxAllowed?: number;
  upgradeRequired?: boolean;
}

/**
 * Get the effective plan for a user.
 * With DodoPayments native trials, trial users are PRO - no special handling needed.
 * DodoPayments handles trial expiration by cancelling the subscription.
 */
export function getEffectivePlan(user: {
  currentPlan: PlanType;
}): PlanType {
  return user.currentPlan;
}

/**
 * Check if user can create a new organization
 */
export async function canCreateOrganization(
  userId: string
): Promise<LimitCheckResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { currentPlan: true },
  });

  if (!user) {
    return { allowed: false, reason: "User not found" };
  }

  const effectivePlan = getEffectivePlan(user);
  const limits = getPlanLimits(effectivePlan);

  const currentOrgCount = await prisma.organization.count({
    where: { ownerId: userId },
  });

  if (currentOrgCount >= limits.maxOrgs) {
    return {
      allowed: false,
      reason: `Your ${effectivePlan} plan allows up to ${limits.maxOrgs} organization(s). Upgrade to create more.`,
      currentCount: currentOrgCount,
      maxAllowed: limits.maxOrgs,
      upgradeRequired: true,
    };
  }

  return { allowed: true, currentCount: currentOrgCount, maxAllowed: limits.maxOrgs };
}

/**
 * Check if user can create a new project
 */
export async function canCreateProject(userId: string): Promise<LimitCheckResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { currentPlan: true },
  });

  if (!user) {
    return { allowed: false, reason: "User not found" };
  }

  const effectivePlan = getEffectivePlan(user);
  const limits = getPlanLimits(effectivePlan);

  if (limits.maxProjects === Infinity) {
    return { allowed: true };
  }

  const currentProjectCount = await prisma.project.count({
    where: { createdById: userId, isArchived: false },
  });

  if (currentProjectCount >= limits.maxProjects) {
    return {
      allowed: false,
      reason: `Your ${effectivePlan} plan allows up to ${limits.maxProjects} project(s). Upgrade to create more.`,
      currentCount: currentProjectCount,
      maxAllowed: limits.maxProjects,
      upgradeRequired: true,
    };
  }

  return {
    allowed: true,
    currentCount: currentProjectCount,
    maxAllowed: limits.maxProjects,
  };
}

/**
 * Check if user can create a new secret
 */
export async function canCreateSecret(userId: string): Promise<LimitCheckResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { currentPlan: true },
  });

  if (!user) {
    return { allowed: false, reason: "User not found" };
  }

  const effectivePlan = getEffectivePlan(user);
  const limits = getPlanLimits(effectivePlan);

  if (limits.maxSecrets === Infinity) {
    return { allowed: true };
  }

  const currentSecretCount = await prisma.secret.count({
    where: { createdById: userId },
  });

  if (currentSecretCount >= limits.maxSecrets) {
    return {
      allowed: false,
      reason: `Your ${effectivePlan} plan allows up to ${limits.maxSecrets} secret(s). Upgrade to create more.`,
      currentCount: currentSecretCount,
      maxAllowed: limits.maxSecrets,
      upgradeRequired: true,
    };
  }

  return {
    allowed: true,
    currentCount: currentSecretCount,
    maxAllowed: limits.maxSecrets,
  };
}

/**
 * Atomically check limit and create a secret in a single transaction.
 * Prevents race conditions where two concurrent requests could both pass the limit check.
 */
export async function createSecretWithLimitCheck(
  userId: string,
  secretData: {
    id: string;
    key: string;
    encryptedValue: string;
    encryptedValueIV: string;
    projectId: string;
    environmentId: string;
  }
): Promise<{
  success: boolean;
  secret?: {
    id: string;
    key: string;
    encryptedValue: string;
    encryptedValueIV: string;
    projectId: string;
    environmentId: string;
    createdById: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
  error?: string;
  limitCheck?: LimitCheckResult;
}> {
  return prisma.$transaction(async (tx) => {
    // Get user's plan
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { currentPlan: true },
    });

    if (!user) {
      return { success: false, error: "User not found" };
    }

    const effectivePlan = getEffectivePlan(user);
    const limits = getPlanLimits(effectivePlan);

    // Check limit (skip if unlimited)
    if (limits.maxSecrets !== Infinity) {
      const currentSecretCount = await tx.secret.count({
        where: { createdById: userId },
      });

      if (currentSecretCount >= limits.maxSecrets) {
        return {
          success: false,
          error: "Secret limit reached",
          limitCheck: {
            allowed: false,
            reason: `Your ${effectivePlan} plan allows up to ${limits.maxSecrets} secret(s). Upgrade to create more.`,
            currentCount: currentSecretCount,
            maxAllowed: limits.maxSecrets,
            upgradeRequired: true,
          },
        };
      }
    }

    // Check for duplicate key
    const existingSecret = await tx.secret.findUnique({
      where: {
        projectId_environmentId_key: {
          projectId: secretData.projectId,
          environmentId: secretData.environmentId,
          key: secretData.key,
        },
      },
    });

    if (existingSecret) {
      return {
        success: false,
        error: `Secret ${secretData.key} already exists in this environment`,
      };
    }

    // Create the secret
    const secret = await tx.secret.create({
      data: {
        id: secretData.id,
        key: secretData.key,
        encryptedValue: secretData.encryptedValue,
        encryptedValueIV: secretData.encryptedValueIV,
        projectId: secretData.projectId,
        environmentId: secretData.environmentId,
        createdById: userId,
      },
    });

    return { success: true, secret };
  });
}

/**
 * Check if user can invite a new member to an organization
 */
export async function canInviteMember(
  userId: string,
  organizationId: string
): Promise<LimitCheckResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { currentPlan: true },
  });

  if (!user) {
    return { allowed: false, reason: "User not found" };
  }

  const effectivePlan = getEffectivePlan(user);
  const limits = getPlanLimits(effectivePlan);

  // Unlimited members for enterprise plans
  if (limits.maxMembers === Infinity) {
    return { allowed: true };
  }

  // Count active members in the organization (excluding soft-deleted)
  const currentMemberCount = await prisma.organizationMember.count({
    where: {
      organizationId,
      deletedAt: null,
    },
  });

  // Count pending invitations
  const pendingInviteCount = await prisma.invitation.count({
    where: {
      organizationId,
      status: "PENDING",
    },
  });

  const totalCount = currentMemberCount + pendingInviteCount;

  if (totalCount >= limits.maxMembers) {
    return {
      allowed: false,
      reason: `Your ${effectivePlan} plan allows up to ${limits.maxMembers} team member(s). Upgrade to invite more.`,
      currentCount: totalCount,
      maxAllowed: limits.maxMembers,
      upgradeRequired: true,
    };
  }

  return {
    allowed: true,
    currentCount: totalCount,
    maxAllowed: limits.maxMembers,
  };
}

/**
 * Get usage statistics for a user
 */
export async function getUserUsageStats(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { currentPlan: true },
  });

  if (!user) {
    return null;
  }

  const effectivePlan = getEffectivePlan(user);
  const limits = getPlanLimits(effectivePlan);

  const [orgCount, projectCount, secretCount] = await Promise.all([
    prisma.organization.count({ where: { ownerId: userId } }),
    prisma.project.count({ where: { createdById: userId, isArchived: false } }),
    prisma.secret.count({ where: { createdById: userId } }),
  ]);

  return {
    plan: effectivePlan,
    limits,
    usage: {
      organizations: { current: orgCount, max: limits.maxOrgs },
      projects: { current: projectCount, max: limits.maxProjects },
      secrets: { current: secretCount, max: limits.maxSecrets },
    },
  };
}

/**
 * Check audit log retention based on plan
 */
export function getAuditLogRetentionDate(planType: PlanType): Date {
  const limits = getPlanLimits(planType);
  const retentionDays = limits.auditRetentionDays;

  if (retentionDays === Infinity) {
    // Return a date far in the past to include all logs
    return new Date(0);
  }

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - retentionDays);
  return cutoffDate;
}

/**
 * Member limit status for downgrade blocking
 */
export interface MemberLimitStatus {
  isOverLimit: boolean;
  currentCount: number;
  maxAllowed: number;
  overBy: number;
}

/**
 * Check if an organization is over its member limit based on owner's plan.
 * Used for downgrade blocking - when owner's plan changes, non-owners may lose access.
 */
export async function getOrgMemberLimitStatus(
  organizationId: string
): Promise<MemberLimitStatus> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      owner: { select: { currentPlan: true } },
    },
  });

  if (!org) {
    return { isOverLimit: false, currentCount: 0, maxAllowed: 1, overBy: 0 };
  }

  const effectivePlan = getEffectivePlan(org.owner);
  const limits = getPlanLimits(effectivePlan);

  const currentMemberCount = await prisma.organizationMember.count({
    where: { organizationId, deletedAt: null },
  });

  const isOverLimit = currentMemberCount > limits.maxMembers;
  const overBy = Math.max(0, currentMemberCount - limits.maxMembers);

  return {
    isOverLimit,
    currentCount: currentMemberCount,
    maxAllowed: limits.maxMembers,
    overBy,
  };
}

/**
 * Check if a user is blocked from organization access due to member limit.
 * Owners are NEVER blocked - they need access to fix the situation.
 *
 * This is used for downgrade scenarios where a Pro user (with 3 members)
 * downgrades to Free, and non-owner members should lose access.
 */
export async function checkMemberLimitBlock(
  userId: string,
  organizationId: string
): Promise<{ blocked: boolean; status?: MemberLimitStatus; isOwner: boolean }> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { ownerId: true },
  });

  if (!org) {
    return { blocked: false, isOwner: false };
  }

  const isOwner = org.ownerId === userId;

  // Owners are NEVER blocked - they need access to fix the situation
  if (isOwner) {
    return { blocked: false, isOwner: true };
  }

  const status = await getOrgMemberLimitStatus(organizationId);

  return {
    blocked: status.isOverLimit,
    status,
    isOwner: false,
  };
}

// Re-export token limits for convenience
export {
  validateTokenCreation,
  getTokenUsage,
  canCreateToken,
  getTokenLimits,
  TOKEN_LIMITS,
  type TokenPlanLimits,
  type TokenCreationParams,
  type TokenValidationResult,
} from "./token-limits";
