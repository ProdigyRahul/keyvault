/**
 * Token Permission & Scope Checking
 *
 * Enforces token permissions (READ, WRITE, ADMIN) and
 * scope restrictions (ALL, ORGANIZATION, PROJECT, ENVIRONMENT).
 */

import prisma from "@/lib/db";
import type { ApiToken, TokenPermission, TokenScopeType } from "@/lib/generated/prisma";

/**
 * HTTP error class for permission/scope errors
 */
export class TokenPermissionError extends Error {
  status: number;
  code: string;

  constructor(message: string, code: string, status: number = 403) {
    super(message);
    this.name = "TokenPermissionError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Check if token has the required permission
 */
export function hasPermission(
  token: ApiToken,
  requiredPermission: TokenPermission
): boolean {
  return token.permissions.includes(requiredPermission);
}

/**
 * Assert token has required permission, throw if not
 */
export function assertPermission(
  token: ApiToken,
  requiredPermission: TokenPermission
): void {
  if (!hasPermission(token, requiredPermission)) {
    throw new TokenPermissionError(
      `This token lacks the ${requiredPermission} permission`,
      "permission_denied"
    );
  }
}

/**
 * Resource hierarchy for scope checking
 */
interface ResourceHierarchy {
  organizationId: string;
  projectId?: string;
  environmentId?: string;
}

/**
 * Get the full hierarchy for a resource (org -> project -> env)
 */
export async function getResourceHierarchy(
  resourceType: "organization" | "project" | "environment",
  resourceId: string
): Promise<ResourceHierarchy> {
  switch (resourceType) {
    case "organization":
      return { organizationId: resourceId };

    case "project": {
      const project = await prisma.project.findUnique({
        where: { id: resourceId },
        select: { organizationId: true },
      });
      if (!project) {
        throw new TokenPermissionError("Project not found", "not_found", 404);
      }
      return { organizationId: project.organizationId, projectId: resourceId };
    }

    case "environment": {
      const env = await prisma.environment.findUnique({
        where: { id: resourceId },
        include: { project: { select: { organizationId: true } } },
      });
      if (!env) {
        throw new TokenPermissionError("Environment not found", "not_found", 404);
      }
      return {
        organizationId: env.project.organizationId,
        projectId: env.projectId,
        environmentId: resourceId,
      };
    }
  }
}

/**
 * Check if token's scope allows access to a resource
 */
export async function checkTokenScope(
  token: ApiToken,
  resourceType: "organization" | "project" | "environment",
  resourceId: string
): Promise<boolean> {
  // ALL scope allows everything
  if (token.scopeType === "ALL") {
    return true;
  }

  const hierarchy = await getResourceHierarchy(resourceType, resourceId);

  switch (token.scopeType) {
    case "ORGANIZATION":
      return hierarchy.organizationId === token.scopeId;

    case "PROJECT":
      return hierarchy.projectId === token.scopeId;

    case "ENVIRONMENT":
      return hierarchy.environmentId === token.scopeId;

    default:
      return false;
  }
}

/**
 * Assert token scope allows access, throw if not
 */
export async function assertTokenScope(
  token: ApiToken,
  resourceType: "organization" | "project" | "environment",
  resourceId: string
): Promise<void> {
  const hasAccess = await checkTokenScope(token, resourceType, resourceId);

  if (!hasAccess) {
    const scopeNames: Record<TokenScopeType, string> = {
      ALL: "all resources",
      ORGANIZATION: "organization",
      PROJECT: "project",
      ENVIRONMENT: "environment",
    };

    throw new TokenPermissionError(
      `This token is scoped to a specific ${scopeNames[token.scopeType]} and doesn't have access to this ${resourceType}`,
      "scope_denied"
    );
  }
}

/**
 * Full permission check: verify both permission and scope
 */
export async function assertTokenAccess(
  token: ApiToken,
  requiredPermission: TokenPermission,
  resourceType: "organization" | "project" | "environment",
  resourceId: string
): Promise<void> {
  // Check permission first (cheaper, no DB call)
  assertPermission(token, requiredPermission);

  // Then check scope
  await assertTokenScope(token, resourceType, resourceId);
}
