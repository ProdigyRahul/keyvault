import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

interface RouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

/**
 * PATCH /api/projects/[projectId]/archive
 * Archive or restore a project (soft delete)
 *
 * Body: { archive: boolean }
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { projectId } = await context.params;
    const body = await request.json();

    // Validate request body
    if (typeof body.archive !== "boolean") {
      return NextResponse.json(
        { error: "Invalid request: archive must be a boolean" },
        { status: 400 }
      );
    }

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
    });

    if (!project) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const updatedProject = await prisma.project.update({
      where: { id: projectId },
      data: {
        isArchived: body.archive,
        archivedAt: body.archive ? new Date() : null,
      },
    });

    return NextResponse.json({
      success: true,
      project: {
        id: updatedProject.id,
        name: updatedProject.name,
        isArchived: updatedProject.isArchived,
        archivedAt: updatedProject.archivedAt,
      },
    });
  } catch (error) {
    console.error("Archive project error:", error);
    return NextResponse.json(
      { error: "Failed to archive project" },
      { status: 500 }
    );
  }
}
