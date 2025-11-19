/**
 * Role-Based Access Control (RBAC) Utilities
 * Centralized permission checking for organization, project, and environment levels
 */

import prisma from "./db";

// ============================================
// Type Definitions
// ============================================

export type OrganizationRole = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";
export type ProjectRole = "ADMIN" | "MEMBER" | "VIEWER";
export type EnvironmentRole = "MEMBER" | "VIEWER";

export interface OrgPermissionContext {
  userId: string;
  organizationId: string;
}

export interface ProjectPermissionContext extends OrgPermissionContext {
  projectId: string;
}

export interface EnvironmentPermissionContext extends ProjectPermissionContext {
  environmentId: string;
}

// ============================================
// Organization-Level RBAC
// ============================================

/**
 * Get user's organization role
 */
export async function getOrgRole(
  userId: string,
  organizationId: string
): Promise<OrganizationRole | null> {
  const member = await prisma.organizationMember.findUnique({
    where: {
      organizationId_userId: {
        organizationId,
        userId,
      },
      deletedAt: null,
    },
    select: { role: true },
  });

  return member?.role as OrganizationRole | null;
}

/**
 * Check if user is a member of the organization
 */
export async function isOrgMember(
  userId: string,
  organizationId: string
): Promise<boolean> {
  const role = await getOrgRole(userId, organizationId);
  return role !== null;
}

/**
 * Check if user has OWNER or ADMIN role
 */
export async function isOrgOwnerOrAdmin(
  userId: string,
  organizationId: string
): Promise<boolean> {
  const role = await getOrgRole(userId, organizationId);
  return role === "OWNER" || role === "ADMIN";
}

/**
 * Check if user has OWNER role
 */
export async function isOrgOwner(
  userId: string,
  organizationId: string
): Promise<boolean> {
  const role = await getOrgRole(userId, organizationId);
  return role === "OWNER";
}

/**
 * Check if user can invite members (OWNER or ADMIN)
 */
export async function canInviteMembers(
  userId: string,
  organizationId: string
): Promise<boolean> {
  return isOrgOwnerOrAdmin(userId, organizationId);
}

/**
 * Check if user can remove another member
 * - OWNER can remove anyone (except last OWNER)
 * - ADMIN can only remove MEMBER and VIEWER
 */
export async function canRemoveMember(
  requesterId: string,
  targetUserId: string,
  organizationId: string
): Promise<{ allowed: boolean; reason?: string }> {
  const requesterRole = await getOrgRole(requesterId, organizationId);
  const targetRole = await getOrgRole(targetUserId, organizationId);

  if (!requesterRole || !targetRole) {
    return { allowed: false, reason: "User not found in organization" };
  }

  // OWNER can remove anyone except last OWNER
  if (requesterRole === "OWNER") {
    if (targetRole === "OWNER") {
      const ownerCount = await prisma.organizationMember.count({
        where: {
          organizationId,
          role: "OWNER",
          deletedAt: null,
        },
      });

      if (ownerCount <= 1) {
        return { allowed: false, reason: "Cannot remove the last OWNER" };
      }
    }
    return { allowed: true };
  }

  // ADMIN can only remove MEMBER and VIEWER
  if (requesterRole === "ADMIN") {
    if (targetRole === "MEMBER" || targetRole === "VIEWER") {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: "ADMIN can only remove MEMBER and VIEWER roles",
    };
  }

  return { allowed: false, reason: "Insufficient permissions" };
}

/**
 * Check if user can change member roles (OWNER only)
 */
export async function canChangeMemberRole(
  userId: string,
  organizationId: string
): Promise<boolean> {
  return isOrgOwner(userId, organizationId);
}

/**
 * Check organization-level permissions for resource operations
 * - OWNER/ADMIN/MEMBER: Can create/update/delete
 * - VIEWER: Read-only
 */
export async function checkOrgWritePermission(
  userId: string,
  organizationId: string
): Promise<{ allowed: boolean; role: OrganizationRole | null }> {
  const role = await getOrgRole(userId, organizationId);

  if (!role) {
    return { allowed: false, role: null };
  }

  // VIEWER is read-only
  if (role === "VIEWER") {
    return { allowed: false, role };
  }

  return { allowed: true, role };
}

// ============================================
// Project-Level RBAC
// ============================================

/**
 * Get user's project role
 * Returns null if user is not a project member
 * Falls back to organization role if project-level access is not restricted
 */
export async function getProjectRole(
  userId: string,
  projectId: string
): Promise<{ role: ProjectRole | null; orgRole: OrganizationRole | null }> {
  // Check if user is a project member
  const projectMember = await prisma.projectMember.findUnique({
    where: {
      projectId_userId: {
        projectId,
        userId,
      },
    },
    select: { role: true },
  });

  // Get project's organization
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { organizationId: true },
  });

  if (!project) {
    return { role: null, orgRole: null };
  }

  const orgRole = await getOrgRole(userId, project.organizationId);

  // If user has project-specific role, use that
  if (projectMember) {
    return { role: projectMember.role as ProjectRole, orgRole };
  }

  // CRITICAL FIX: Org owners and admins always have project admin access
  // This prevents owners from losing access when first member is added
  if (orgRole === "OWNER" || orgRole === "ADMIN") {
    return { role: "ADMIN" as ProjectRole, orgRole };
  }

  // Check if there are ANY project members (project-level restriction enabled)
  const hasProjectMembers = await prisma.projectMember.count({
    where: { projectId },
  });

  // If project has specific members, user must be in that list
  if (hasProjectMembers > 0) {
    return { role: null, orgRole };
  }

  // No project-level restriction: use org role
  // Map org role to project role
  // NOTE: OWNER/ADMIN already handled above, so only MEMBER/VIEWER reach here
  if (orgRole === "MEMBER") {
    return { role: "MEMBER" as ProjectRole, orgRole };
  }
  if (orgRole === "VIEWER") {
    return { role: "VIEWER" as ProjectRole, orgRole };
  }

  return { role: null, orgRole: null };
}

/**
 * Check if user can access a project (read)
 */
export async function canAccessProject(
  userId: string,
  projectId: string
): Promise<boolean> {
  const { role } = await getProjectRole(userId, projectId);
  return role !== null;
}

/**
 * Check if user can write to a project (create/update/delete secrets)
 */
export async function canWriteToProject(
  userId: string,
  projectId: string
): Promise<boolean> {
  const { role } = await getProjectRole(userId, projectId);
  return role === "ADMIN" || role === "MEMBER";
}

/**
 * Check if user can manage project settings (ADMIN only)
 */
export async function canManageProject(
  userId: string,
  projectId: string
): Promise<boolean> {
  const { role, orgRole } = await getProjectRole(userId, projectId);

  // Org OWNER/ADMIN can always manage projects
  if (orgRole === "OWNER" || orgRole === "ADMIN") {
    return true;
  }

  // Project ADMIN can manage
  return role === "ADMIN";
}

// ============================================
// Environment-Level RBAC
// ============================================

/**
 * Get user's environment role
 * Returns null if user is not an environment member
 * Falls back to project role if environment-level access is not restricted
 */
export async function getEnvironmentRole(
  userId: string,
  environmentId: string
): Promise<{
  role: EnvironmentRole | null;
  projectRole: ProjectRole | null;
  orgRole: OrganizationRole | null;
}> {
  // Check if user is an environment member
  const envMember = await prisma.environmentMember.findUnique({
    where: {
      environmentId_userId: {
        environmentId,
        userId,
      },
    },
    select: { role: true },
  });

  // Get environment's project
  const environment = await prisma.environment.findUnique({
    where: { id: environmentId },
    select: { projectId: true },
  });

  if (!environment) {
    return { role: null, projectRole: null, orgRole: null };
  }

  const { role: projectRole, orgRole } = await getProjectRole(
    userId,
    environment.projectId
  );

  // If user has environment-specific role, use that
  if (envMember) {
    return { role: envMember.role as EnvironmentRole, projectRole, orgRole };
  }

  // Org OWNER/ADMIN always have implicit access, even to restricted environments
  // This check must happen BEFORE checking environment membership restrictions
  if (orgRole === "OWNER" || orgRole === "ADMIN") {
    return {
      role: "MEMBER" as EnvironmentRole, // Full access for org admins
      projectRole,
      orgRole,
    };
  }

  // Check if there are ANY environment members (env-level restriction enabled)
  const hasEnvMembers = await prisma.environmentMember.count({
    where: { environmentId },
  });

  // If environment has specific members, user must be in that list
  // Regular members don't get implicit access to restricted environments
  if (hasEnvMembers > 0) {
    return { role: null, projectRole, orgRole };
  }

  // No environment-level restriction and no explicit membership
  // Allow project members to access (backward compatibility)
  if (projectRole !== null) {
    return { role: "MEMBER" as EnvironmentRole, projectRole, orgRole };
  }

  // No access
  return { role: null, projectRole, orgRole };
}

/**
 * Check if user can access an environment (read)
 */
export async function canAccessEnvironment(
  userId: string,
  environmentId: string
): Promise<boolean> {
  const { role } = await getEnvironmentRole(userId, environmentId);
  return role !== null;
}

/**
 * Check if user can write to an environment (create/update/delete secrets)
 */
export async function canWriteToEnvironment(
  userId: string,
  environmentId: string
): Promise<boolean> {
  const { role } = await getEnvironmentRole(userId, environmentId);
  return role === "MEMBER";
}

// ============================================
// Utility Functions
// ============================================

/**
 * Get comprehensive user permissions for a secret
 * Checks org → project → environment hierarchy
 */
export async function getSecretPermissions(
  userId: string,
  secretId: string
): Promise<{
  canRead: boolean;
  canWrite: boolean;
  reason?: string;
}> {
  // Get secret with relations
  const secret = await prisma.secret.findUnique({
    where: { id: secretId },
    include: {
      environment: {
        include: {
          project: {
            include: {
              organization: true,
            },
          },
        },
      },
    },
  });

  if (!secret) {
    return { canRead: false, canWrite: false, reason: "Secret not found" };
  }

  // Check org membership first
  const orgRole = await getOrgRole(
    userId,
    secret.environment.project.organizationId
  );

  if (!orgRole) {
    return {
      canRead: false,
      canWrite: false,
      reason: "Not a member of this organization",
    };
  }

  // Check environment-level permissions
  const { role: envRole } = await getEnvironmentRole(
    userId,
    secret.environmentId
  );

  if (envRole === null) {
    return {
      canRead: false,
      canWrite: false,
      reason: "No access to this environment",
    };
  }

  if (envRole === "VIEWER") {
    return { canRead: true, canWrite: false };
  }

  // MEMBER can read and write
  return { canRead: true, canWrite: true };
}

/**
 * Assert user has read access to environment (throws 403 if denied)
 * Returns the environment role, project role, and org role if access is granted
 */
export async function assertEnvironmentReadPermission(
  userId: string,
  environmentId: string
): Promise<{
  role: EnvironmentRole;
  projectRole: ProjectRole | null;
  orgRole: OrganizationRole | null;
}> {
  const { role, projectRole, orgRole } = await getEnvironmentRole(
    userId,
    environmentId
  );

  if (role === null) {
    // Fetch environment name for better error message
    const environment = await prisma.environment.findUnique({
      where: { id: environmentId },
      select: { name: true },
    });

    const error: any = new Error(
      `Access denied: You don't have access to the ${
        environment?.name || "this"
      } environment. Ask a project admin to grant you access.`
    );
    error.status = 403;
    error.reason = "environment_access_denied";
    throw error;
  }

  return { role, projectRole, orgRole };
}

/**
 * Assert user has write access to environment (throws 403 if denied)
 * Checks both read access AND that the role is MEMBER (not VIEWER)
 */
export async function assertEnvironmentWritePermission(
  userId: string,
  environmentId: string
): Promise<void> {
  const { role } = await assertEnvironmentReadPermission(userId, environmentId);

  if (role !== "MEMBER") {
    const environment = await prisma.environment.findUnique({
      where: { id: environmentId },
      select: { name: true },
    });

    const error: any = new Error(
      `Access denied: You have read-only access to the ${
        environment?.name || "this"
      } environment.`
    );
    error.status = 403;
    error.reason = "environment_write_denied";
    throw error;
  }
}

/**
 * Assert user has permission, throw error if not
 */
export async function assertOrgPermission(
  userId: string,
  organizationId: string,
  requiredRole?: OrganizationRole
) {
  const role = await getOrgRole(userId, organizationId);

  if (!role) {
    throw new Error("Not a member of this organization");
  }

  if (requiredRole) {
    const hierarchy: OrganizationRole[] = ["VIEWER", "MEMBER", "ADMIN", "OWNER"];
    const userLevel = hierarchy.indexOf(role);
    const requiredLevel = hierarchy.indexOf(requiredRole);

    if (userLevel < requiredLevel) {
      throw new Error(`Requires ${requiredRole} role or higher`);
    }
  }
}

/**
 * Assert user can write to project
 */
export async function assertProjectWritePermission(
  userId: string,
  projectId: string
) {
  const canWrite = await canWriteToProject(userId, projectId);
  if (!canWrite) {
    throw new Error("No write access to this project");
  }
}
