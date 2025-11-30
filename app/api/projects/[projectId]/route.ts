import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { canAccessProject, getAccessibleEnvironmentIds, canManageProject } from "@/lib/rbac";
import { checkMemberLimitBlock } from "@/lib/billing/limits";
import {
  createAuditLog,
  extractRequestMetadata,
  AUDIT_ACTIONS,
} from "@/lib/audit";

interface RouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

/**
 * GET /api/projects/[projectId]
 * Get project details including wrapped vault key
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { projectId } = await context.params;

    // Check RBAC first (before querying project data)
    const hasAccess = await canAccessProject(session.user.id, projectId);

    if (!hasAccess) {
      // Return 404 (not 403) to avoid confirming project existence
      return NextResponse.json(
        { error: "Project not found" },
        { status: 404 }
      );
    }

    // Get project's organization for member limit check
    const projectForLimit = await prisma.project.findUnique({
      where: { id: projectId },
      select: { organizationId: true },
    });

    if (projectForLimit) {
      const memberBlock = await checkMemberLimitBlock(
        session.user.id,
        projectForLimit.organizationId
      );
      if (memberBlock.blocked) {
        return NextResponse.json(
          {
            error: "Access restricted",
            reason: "organization_over_member_limit",
            message: `Organization has ${memberBlock.status?.currentCount} members but the owner's plan allows ${memberBlock.status?.maxAllowed}. Contact the organization owner to upgrade.`,
            upgradeRequired: true,
          },
          { status: 403 }
        );
      }
    }

    // Get accessible environment IDs for environment filtering
    const accessibleEnvIds = await getAccessibleEnvironmentIds(
      session.user.id,
      projectId
    );

    // Only fetch project data if user has access
    const project = await prisma.project.findFirst({
      where: {
        id: projectId,
        organization: {
          members: {
            some: { userId: session.user.id },
          },
        },
      },
      select: {
        id: true,
        name: true,
        description: true,
        wrappedProjectVaultKey: true,
        wrappedProjectVaultKeyIV: true,
        isArchived: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,
        organizationId: true,
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
        createdBy: {
          select: {
            name: true,
            email: true,
          },
        },
        environments: {
          where: {
            id: { in: accessibleEnvIds }, // Filter to only accessible environments
          },
          select: {
            id: true,
            name: true,
            color: true,
            _count: {
              select: {
                secrets: true,
              },
            },
          },
        },
        _count: {
          select: {
            secrets: true,
          },
        },
      },
    });

    if (!project) {
      return NextResponse.json(
        { error: "Project not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(project);
  } catch (error) {
    console.error("Get project error:", error);
    return NextResponse.json(
      { error: "Failed to fetch project" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/projects/[projectId]
 * Update project name and description
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { projectId } = await context.params;
    const body = await request.json();

    // Check user has access to project
    const project = await prisma.project.findFirst({
      where: {
        id: projectId,
        organization: {
          members: {
            some: { userId: session.user.id },
          },
        },
      },
      select: {
        id: true,
        name: true,
        description: true,
        organizationId: true,
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // SECURITY FIX: Check if user can manage project (OWNER/ADMIN/PROJECT_ADMIN only)
    const canManage = await canManageProject(session.user.id, projectId);
    if (!canManage) {
      return NextResponse.json(
        { error: "Forbidden: Only organization OWNER/ADMIN or project ADMIN can update projects" },
        { status: 403 }
      );
    }

    const updatedProject = await prisma.project.update({
      where: { id: projectId },
      data: {
        name: body.name,
        description: body.description,
      },
    });

    // Audit log: Project updated
    await createAuditLog({
      organizationId: project.organizationId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.PROJECT_UPDATED,
      entityType: "project",
      entityId: project.id,
      metadata: {
        projectId: project.id,
        oldName: project.name,
        newName: updatedProject.name,
        oldDescription: project.description || "",
        newDescription: updatedProject.description || "",
      },
      ...extractRequestMetadata(request),
    });

    return NextResponse.json({
      success: true,
      project: {
        id: updatedProject.id,
        name: updatedProject.name,
        description: updatedProject.description,
      },
    });
  } catch (error) {
    console.error("Update project error:", error);
    return NextResponse.json(
      { error: "Failed to update project" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/projects/[projectId]
 * Permanently delete project
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { projectId } = await context.params;

    // Check user has access and fetch project details for audit log
    const project = await prisma.project.findFirst({
      where: {
        id: projectId,
        organization: {
          members: {
            some: { userId: session.user.id },
          },
        },
      },
      select: {
        id: true,
        name: true,
        organizationId: true,
        _count: {
          select: {
            secrets: true,
            environments: true,
          },
        },
        secrets: {
          select: {
            key: true,
          },
          take: 50, // First 50 secret keys for audit log
        },
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // SECURITY FIX: Check if user can manage project (OWNER/ADMIN/PROJECT_ADMIN only)
    const canManage = await canManageProject(session.user.id, projectId);
    if (!canManage) {
      return NextResponse.json(
        { error: "Forbidden: Only organization OWNER/ADMIN or project ADMIN can delete projects" },
        { status: 403 }
      );
    }

    // Delete project (cascade will delete environments and secrets)
    await prisma.project.delete({
      where: { id: projectId },
    });

    // Audit log: Project deleted
    await createAuditLog({
      organizationId: project.organizationId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.PROJECT_DELETED,
      entityType: "project",
      entityId: project.id,
      metadata: {
        projectId: project.id,
        projectName: project.name,
        secretCount: project._count.secrets,
        environmentCount: project._count.environments,
        deletedSecretKeys: project.secrets.map((s) => s.key),
      },
      ...extractRequestMetadata(request),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete project error:", error);
    return NextResponse.json(
      { error: "Failed to delete project" },
      { status: 500 }
    );
  }
}
