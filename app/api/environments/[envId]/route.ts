import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { z } from "zod";
import {
  createAuditLog,
  extractRequestMetadata,
  AUDIT_ACTIONS,
} from "@/lib/audit";
import { canManageProject } from "@/lib/rbac";

interface RouteContext {
  params: Promise<{
    envId: string;
  }>;
}

const updateEnvironmentSchema = z.object({
  name: z.string().min(1).max(30),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
});

/**
 * PATCH /api/environments/[envId]
 * Update environment name and color
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { envId } = await context.params;
    const body = await request.json();

    const validation = updateEnvironmentSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { name, color } = validation.data;

    // Check that user has access to the project containing this environment
    const environment = await prisma.environment.findUnique({
      where: { id: envId },
      select: {
        id: true,
        name: true,
        color: true,
        projectId: true,
        project: {
          select: {
            id: true,
            name: true,
            organizationId: true,
            organization: {
              select: {
                members: {
                  where: {
                    userId: session.user.id,
                    deletedAt: null,
                  },
                  select: {
                    userId: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!environment) {
      return NextResponse.json(
        { error: "Environment not found" },
        { status: 404 }
      );
    }

    // Check user is member of the organization
    if (environment.project.organization.members.length === 0) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Check user has project management permission (ADMIN/OWNER at project or org level)
    const canManage = await canManageProject(
      session.user.id,
      environment.projectId
    );
    if (!canManage) {
      return NextResponse.json(
        { error: "You need project admin permissions to update environments" },
        { status: 403 }
      );
    }

    // Store old values for audit log
    const oldName = environment.name;
    const oldColor = environment.color;

    // Update the environment
    const updatedEnvironment = await prisma.environment.update({
      where: { id: envId },
      data: {
        name,
        color,
      },
    });

    // Audit log: Environment updated
    await createAuditLog({
      organizationId: environment.project.organizationId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.ENVIRONMENT_UPDATED,
      entityType: "environment",
      entityId: environment.id,
      metadata: {
        environmentId: environment.id,
        projectId: environment.projectId,
        projectName: environment.project.name,
        oldName,
        newName: updatedEnvironment.name,
        oldColor,
        newColor: updatedEnvironment.color,
      },
      ...extractRequestMetadata(request),
    });

    return NextResponse.json({
      success: true,
      environment: {
        id: updatedEnvironment.id,
        name: updatedEnvironment.name,
        color: updatedEnvironment.color,
      },
    });
  } catch (error) {
    console.error("Update environment error:", error);
    return NextResponse.json(
      { error: "Failed to update environment" },
      { status: 500 }
    );
  }
}
