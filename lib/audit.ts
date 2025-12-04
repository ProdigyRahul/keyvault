/**
 * Audit Logging Utilities
 * Day 8-10: Team Collaboration & Invites
 * Enhanced: Comprehensive audit logging for all operations
 */

import prisma from "./db";
import { NextRequest } from "next/server";
import { Prisma } from "@/lib/generated/prisma";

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
