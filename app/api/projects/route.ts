import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { z } from "zod";
import { canAccessProject, getAccessibleEnvironmentIds } from "@/lib/rbac";
import {
  createAuditLog,
  extractRequestMetadata,
  AUDIT_ACTIONS,
} from "@/lib/audit";
import { canCreateProject, checkMemberLimitBlock } from "@/lib/billing/limits";

const createProjectSchema = z.object({
  id: z.string().min(1), // Client-generated ID for AAD binding (CUID v2)
  organizationId: z.string().min(1),
  name: z.string().min(3).max(50),
  description: z.string().max(200).optional(),
  wrappedProjectVaultKey: z.string(),
  wrappedProjectVaultKeyIV: z.string(),
  kdfSalt: z.string().optional(), // For stale session validation
  environments: z
    .array(
      z.object({
        name: z.string().min(1).max(30),
        color: z.string().regex(/^#[0-9A-Fa-f]{6}$/), // Hex color
      })
    )
    .min(1, "At least one environment is required"),
});

/**
 * GET /api/projects?organizationId=xxx
 * List projects for an organization
 */
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const organizationId = searchParams.get("organizationId");
    const includeArchived = searchParams.get("includeArchived") === "true";

    if (!organizationId) {
      return NextResponse.json(
        { error: "organizationId is required" },
        { status: 400 }
      );
    }

    // Check user is member of organization
    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    if (!membership) {
      return NextResponse.json(
        { error: "Not a member of this organization" },
        { status: 403 }
      );
    }

    // Check if user is blocked due to organization being over member limit
    const memberBlock = await checkMemberLimitBlock(session.user.id, organizationId);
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

    const projects = await prisma.project.findMany({
      where: {
        organizationId,
        ...(includeArchived ? {} : { isArchived: false }),
      },
      select: {
        id: true,
        name: true,
        description: true,
        isArchived: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,
        createdBy: {
          select: {
            name: true,
            email: true,
          },
        },
        _count: {
          select: {
            secrets: true,
            environments: true,
          },
        },
        environments: {
          select: {
            id: true,
            name: true,
            color: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // Filter projects based on RBAC (project-level + environment-level access control)
    const accessibleProjects = await Promise.all(
      projects.map(async (project) => {
        // Check project-level access first
        const hasAccess = await canAccessProject(session.user.id, project.id);
        if (!hasAccess) return null;

        // Get environment IDs this user can access for this project
        const accessibleEnvIds = await getAccessibleEnvironmentIds(
          session.user.id,
          project.id
        );

        // Filter environments to only those the user can access
        const filteredEnvs = project.environments.filter((env) =>
          accessibleEnvIds.includes(env.id)
        );

        // Return project with filtered environments and updated count
        return {
          ...project,
          environments: filteredEnvs,
          _count: {
            ...project._count,
            environments: filteredEnvs.length, // Update count to match filtered envs
          },
        };
      })
    );

    const filteredProjects = accessibleProjects.filter(
      (p): p is NonNullable<typeof p> => p !== null
    );

    return NextResponse.json({ projects: filteredProjects });
  } catch (error) {
    console.error("Get projects error:", error);
    return NextResponse.json(
      { error: "Failed to fetch projects" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/projects
 * Create a new project
 */
export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const validation = createProjectSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const data = validation.data;

    // Check user is member of organization
    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: data.organizationId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    if (!membership) {
      return NextResponse.json(
        { error: "Not a member of this organization" },
        { status: 403 }
      );
    }

    // Only OWNER and ADMIN can create projects
    if (membership.role !== "OWNER" && membership.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only organization owners and admins can create projects" },
        { status: 403 }
      );
    }

    // Check project limit based on plan
    const limitCheck = await canCreateProject(session.user.id);
    if (!limitCheck.allowed) {
      return NextResponse.json(
        {
          error: "Project limit reached",
          message: limitCheck.reason,
          upgradeRequired: limitCheck.upgradeRequired,
          currentCount: limitCheck.currentCount,
          maxAllowed: limitCheck.maxAllowed,
        },
        { status: 403 }
      );
    }

    // Create project with environments in transaction
    const project = await prisma.$transaction(async (tx) => {
      const newProject = await tx.project.create({
        data: {
          id: data.id, // Use client-generated ID (matches AAD binding)
          name: data.name,
          description: data.description,
          organizationId: data.organizationId,
          wrappedProjectVaultKey: data.wrappedProjectVaultKey,
          wrappedProjectVaultKeyIV: data.wrappedProjectVaultKeyIV,
          createdById: session.user.id,
        },
      });

      // Create environments
      await tx.environment.createMany({
        data: data.environments.map((env) => ({
          name: env.name,
          color: env.color,
          projectId: newProject.id,
        })),
      });

      // Auto-create ProjectMember for creator with ADMIN role
      // This activates "restriction mode" - only explicit members can access
      // New team members will see ZERO projects until explicitly added
      await tx.projectMember.create({
        data: {
          projectId: newProject.id,
          userId: session.user.id,
          role: "ADMIN",
        },
      });

      return newProject;
    });

    // Audit log: Project created
    await createAuditLog({
      organizationId: data.organizationId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.PROJECT_CREATED,
      entityType: "project",
      entityId: project.id,
      metadata: {
        projectId: project.id,
        projectName: project.name,
        environmentCount: data.environments.length,
        environmentNames: data.environments.map((e) => e.name),
      },
      ...extractRequestMetadata(request),
    });

    return NextResponse.json({
      success: true,
      project: {
        id: project.id,
        name: project.name,
      },
    });
  } catch (error) {
    console.error("Create project error:", error);
    return NextResponse.json(
      { error: "Failed to create project" },
      { status: 500 }
    );
  }
}
