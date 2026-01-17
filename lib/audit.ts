/**
 * Audit Logging Utilities
 * Day 8-10: Team Collaboration & Invites
 * Enhanced: Comprehensive audit logging for all operations
 */

import prisma from "./db";
import { NextRequest } from "next/server";
import { Prisma, AuditSource } from "@/lib/generated/prisma";

// Re-export AuditSource for convenience
export { AuditSource };

/**
 * Audit Action Constants
 * These constants ensure consistency across the codebase
 */
export const AUDIT_ACTIONS = {
  // Organization events
  ORGANIZATION_CREATED: "organization.created",
  ORGANIZATION_UPDATED: "organization.updated",
  ORGANIZATION_DELETED: "organization.deleted",

  // Member events
  MEMBER_INVITED: "member.invited",
  MEMBER_JOINED: "member.joined",
  MEMBER_REMOVED: "member.removed",
  MEMBER_ROLE_CHANGED: "member.role_changed",
  MEMBER_LEFT: "member.left",
  MEMBER_VAULT_KEY_FINALIZED: "member.vault_key_finalized",
  MEMBER_INVITATION_DECLINED: "member.invitation_declined",

  // Project events
  PROJECT_CREATED: "project.created",
  PROJECT_UPDATED: "project.updated",
  PROJECT_DELETED: "project.deleted",
  PROJECT_ARCHIVED: "project.archived",
  PROJECT_RESTORED: "project.restored",
  PROJECT_MEMBER_ADDED: "project.member_added",
  PROJECT_MEMBER_REMOVED: "project.member_removed",
  PROJECT_MEMBER_ROLE_CHANGED: "project.member_role_changed",
  PROJECT_KEY_SHARE_COMPLETED: "project.key_share_completed",

  // Environment events
  ENVIRONMENT_CREATED: "environment.created",
  ENVIRONMENT_UPDATED: "environment.updated",
  ENVIRONMENT_MEMBER_ADDED: "environment.member_added",
  ENVIRONMENT_MEMBER_REMOVED: "environment.member_removed",
  ENVIRONMENT_MEMBER_ROLE_CHANGED: "environment.member_role_changed",
  ENVIRONMENT_ACCESS_GRANTED: "environment.access_granted",
  ENVIRONMENT_ACCESS_REVOKED: "environment.access_revoked",
  ENVIRONMENT_BULK_ACCESS_GRANTED: "environment.bulk_access_granted",

  // Secret events
  SECRET_CREATED: "secret.created",
  SECRET_UPDATED: "secret.updated",
  SECRET_DELETED: "secret.deleted",
  SECRET_ACCESSED: "secret.accessed", // Only logged if org.auditSecretReads is true
  SECRETS_BULK_IMPORTED: "secrets.bulk_imported",
  SECRETS_EXPORTED: "secrets.exported",

  // Token events
  TOKEN_CREATED: "token.created", // API token created for user
  TOKEN_REVOKED: "token.revoked", // API token manually revoked
  TOKEN_RESTORED: "token.restored", // API token restored after being revoked
  TOKEN_ROTATED: "token.rotated", // API token rotated (revoked + new created)
  TOKEN_USED: "token.used", // API token successfully authenticated a request
  TOKEN_EXPIRED: "token.expired", // API token reached expiration time
  TOKEN_FAILED_AUTH: "token.failed_auth", // Failed authentication attempt with token

  // CLI events
  CLI_PULL: "cli.pull", // Secrets pulled via CLI
  CLI_PUSH: "cli.push", // Secrets pushed via CLI
  CLI_LOGIN: "cli.login", // User logged into CLI
  CLI_VAULT_UNLOCK: "cli.vault_unlock", // Vault unlocked via CLI
} as const;

interface CreateAuditLogParams {
  organizationId: string;
  userId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  source?: AuditSource | null;
}

/**
 * Create audit log entry
 * 
 * @param params - Audit log parameters
 * @returns Created audit log entry
 */
export async function createAuditLog(params: CreateAuditLogParams) {
  return prisma.auditLog.create({
    data: {
      organizationId: params.organizationId,
      userId: params.userId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: params.metadata ?? undefined,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      source: params.source ?? undefined,
    },
  });
}

/**
 * Get recent audit logs for an organization
 * 
 * @param organizationId - Organization ID
 * @param limit - Maximum number of logs to return (default: 20)
 * @returns Array of audit log entries with user info
 */
export async function getRecentAuditLogs(
  organizationId: string,
  limit: number = 20
) {
  return prisma.auditLog.findMany({
    where: { organizationId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}

/**
 * Get audit logs filtered by action
 * 
 * @param organizationId - Organization ID
 * @param action - Action to filter by (e.g., "member.invited")
 * @param limit - Maximum number of logs to return
 * @returns Array of audit log entries
 */
export async function getAuditLogsByAction(
  organizationId: string,
  action: string,
  limit: number = 20
) {
  return prisma.auditLog.findMany({
    where: {
      organizationId,
      action,
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}

/**
 * Extract request metadata (IP address, user agent) from NextRequest
 *
 * @param request - Next.js request object
 * @returns Object with ipAddress and userAgent
 */
export function extractRequestMetadata(request: NextRequest) {
  return {
    ipAddress:
      request.headers.get("x-forwarded-for") ||
      request.headers.get("x-real-ip") ||
      "unknown",
    userAgent: request.headers.get("user-agent") || "unknown",
  };
}

/**
 * Check if secret reads should be audited for an organization
 *
 * @param organizationId - Organization ID
 * @returns True if secret reads should be audited
 */
export async function shouldAuditSecretReads(
  organizationId: string
): Promise<boolean> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { auditSecretReads: true },
  });

  return org?.auditSecretReads ?? false;
}

// ============================================
// TOKEN AUDIT LOG HELPERS (Task 9.4)
// ============================================

/**
 * Token-specific audit log metadata
 */
export interface TokenAuditMetadata {
  tokenId?: string;
  tokenPrefix?: string;
  permissions?: string[];
  scopeType?: string;
  scopeId?: string | null;
  expiresAt?: string | null;
  reason?: string;
  failureReason?: string;
  oldTokenId?: string;
  oldTokenPrefix?: string;
  newTokenPrefix?: string;
  projectId?: string;
  environmentId?: string;
  secretCount?: number;
  operation?: string;
}

/**
 * Create token audit log params
 */
interface CreateTokenAuditLogParams {
  organizationId: string;
  userId: string | null;
  action: (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
  tokenId?: string | null;
  metadata?: TokenAuditMetadata;
  source: AuditSource;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Create a token-specific audit log entry with consistent metadata
 *
 * @param params - Token audit log parameters
 * @returns Created audit log entry
 */
export async function createTokenAuditLog(params: CreateTokenAuditLogParams) {
  return createAuditLog({
    organizationId: params.organizationId,
    userId: params.userId,
    action: params.action,
    entityType: "api_token",
    entityId: params.tokenId,
    metadata: params.metadata as Prisma.InputJsonValue | null ?? null,
    source: params.source,
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
  });
}

/**
 * Log a failed token authentication attempt
 *
 * @param params - Failed auth parameters
 */
export async function logTokenFailedAuth(params: {
  tokenPrefix: string;
  failureReason: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  organizationId?: string;
}) {
  // If we don't have an org, we can't log (but we should try to find one from the token)
  if (!params.organizationId) {
    // Try to find token and its org
    const token = await prisma.apiToken.findFirst({
      where: { tokenPrefix: params.tokenPrefix },
      select: {
        user: {
          select: {
            organizationMemberships: {
              where: { deletedAt: null },
              select: { organizationId: true },
              take: 1,
            },
          },
        },
      },
    });

    const orgId = token?.user?.organizationMemberships?.[0]?.organizationId;
    if (!orgId) {
      // Can't log without an organization
      console.warn("Cannot log failed token auth - no organization found");
      return;
    }
    params.organizationId = orgId;
  }

  return createAuditLog({
    organizationId: params.organizationId,
    userId: null, // Unknown user for failed auth
    action: AUDIT_ACTIONS.TOKEN_FAILED_AUTH,
    entityType: "api_token",
    entityId: null,
    metadata: {
      tokenPrefix: params.tokenPrefix,
      failureReason: params.failureReason,
    },
    source: "API",
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
  });
}

/**
 * Log successful token usage
 *
 * @param params - Token usage parameters
 */
export async function logTokenUsed(params: {
  tokenId: string;
  tokenPrefix: string;
  userId: string;
  organizationId: string;
  permissions: string[];
  scopeType: string;
  operation: string;
  source: AuditSource;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  return createTokenAuditLog({
    organizationId: params.organizationId,
    userId: params.userId,
    action: AUDIT_ACTIONS.TOKEN_USED,
    tokenId: params.tokenId,
    metadata: {
      tokenPrefix: params.tokenPrefix,
      permissions: params.permissions,
      scopeType: params.scopeType,
      operation: params.operation,
    },
    source: params.source,
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
  });
}
