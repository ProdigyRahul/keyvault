/**
 * Audit Logging Utilities
 * Day 8-10: Team Collaboration & Invites
 */

import prisma from "./db";

interface CreateAuditLogParams {
  organizationId: string;
  userId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, any> | null;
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
