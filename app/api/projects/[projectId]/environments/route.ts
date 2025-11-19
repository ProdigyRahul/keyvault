import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { getOrgRole } from "@/lib/rbac";

interface RouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

/**
 * GET /api/projects/[projectId]/environments
 * Get all environments for a project
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { projectId } = await context.params;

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
        organizationId: true,
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Check if user is org OWNER/ADMIN
    const orgRole = await getOrgRole(session.user.id, project.organizationId);
    const isOrgAdmin = orgRole === "OWNER" || orgRole === "ADMIN";

    // SECURE BY DEFAULT: Show environments based on explicit grants
    // Exception: Org OWNER/ADMIN can see all environments for management
    const environments = await prisma.environment.findMany({
      where: {
        projectId,
        ...(isOrgAdmin
          ? {} // Show all environments to org admins
          : {
              // Show only environments with explicit access
              environmentMembers: {
                some: {
                  userId: session.user.id,
                },
              },
            }),
      },
      select: {
        id: true,
        name: true,
        color: true,
        createdAt: true,
        _count: {
          select: {
            secrets: true,
          },
        },
      },
      orderBy: {
        createdAt: "asc",
      },
    });

    return NextResponse.json({ environments });
  } catch (error) {
    console.error("Get environments error:", error);
    return NextResponse.json(
      { error: "Failed to fetch environments" },
      { status: 500 }
    );
  }
}
