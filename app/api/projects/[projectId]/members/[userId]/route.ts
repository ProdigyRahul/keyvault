import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { z } from "zod";

const updateMemberSchema = z.object({
  role: z.enum(["ADMIN", "MEMBER", "VIEWER"]),
});

/**
 * PUT /api/projects/[projectId]/members/[userId]
 * Change a project member's role
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string; userId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId, userId } = await params;

  try {
    const body = await request.json();
    const validation = updateMemberSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { role } = validation.data;

    // Fetch project with organization
    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Check requester has permission (OWNER or ADMIN of organization, or project ADMIN)
    const requesterOrgMembership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: project.organizationId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    const requesterProjectMembership = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId: session.user.id,
        },
      },
    });

    const isOrgOwnerOrAdmin =
      requesterOrgMembership &&
      ["OWNER", "ADMIN"].includes(requesterOrgMembership.role);
    const isProjectAdmin =
      requesterProjectMembership && requesterProjectMembership.role === "ADMIN";

    if (!isOrgOwnerOrAdmin && !isProjectAdmin) {
      return NextResponse.json(
        { error: "Forbidden: Organization OWNER/ADMIN or Project ADMIN required" },
        { status: 403 }
      );
    }

    // Fetch target member
    const targetMember = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId,
        },
      },
    });

    if (!targetMember) {
      return NextResponse.json(
        { error: "Member not found in this project" },
        { status: 404 }
      );
    }

    // Update role
    const oldRole = targetMember.role;
    const updatedMember = await prisma.projectMember.update({
      where: {
        projectId_userId: {
          projectId,
          userId,
        },
      },
      data: { role },
    });

    // Fetch user details for response
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
      },
    });

    // Audit log
    await createAuditLog({
      organizationId: project.organizationId,
      userId: session.user.id,
      action: "project.member_role_changed",
      entityType: "projectMember",
      entityId: updatedMember.id,
      metadata: {
        projectId,
        projectName: project.name,
        userId,
        userName: user?.name || user?.email,
        fromRole: oldRole,
        toRole: role,
      },
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "unknown",
      userAgent: request.headers.get("user-agent") || "unknown",
    });

    return NextResponse.json({
      success: true,
      member: {
        ...updatedMember,
        user,
      },
      message: `Role changed from ${oldRole} to ${role}`,
    });
  } catch (error) {
    console.error("Update project member role error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/projects/[projectId]/members/[userId]
 * Remove a member from a project
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string; userId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId, userId } = await params;

  try {
    // Fetch project with organization
    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Check requester has permission (OWNER or ADMIN of organization, or project ADMIN)
    const requesterOrgMembership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: project.organizationId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    const requesterProjectMembership = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId: session.user.id,
        },
      },
    });

    const isOrgOwnerOrAdmin =
      requesterOrgMembership &&
      ["OWNER", "ADMIN"].includes(requesterOrgMembership.role);
    const isProjectAdmin =
      requesterProjectMembership && requesterProjectMembership.role === "ADMIN";

    if (!isOrgOwnerOrAdmin && !isProjectAdmin) {
      return NextResponse.json(
        { error: "Forbidden: Organization OWNER/ADMIN or Project ADMIN required" },
        { status: 403 }
      );
    }

    // Fetch target member
    const targetMember = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId,
        },
      },
    });

    if (!targetMember) {
      return NextResponse.json(
        { error: "Member not found in this project" },
        { status: 404 }
      );
    }

    // Fetch user details for audit log
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
      },
    });

    // Remove project member with proper cascade cleanup in transaction
    // SECURITY FIX: EnvironmentMember records must be deleted when removing from project
    // Otherwise user retains environment-level access after project removal
    await prisma.$transaction(async (tx) => {
      // 1. Delete all EnvironmentMember records for this user in this project's environments
      await tx.environmentMember.deleteMany({
        where: {
          userId,
          environment: {
            projectId,
          },
        },
      });

      // 2. Soft-delete UserProjectKey (revoke access to project vault key)
      await tx.userProjectKey.updateMany({
        where: {
          userId,
          projectId,
        },
        data: {
          deletedAt: new Date(),
        },
      });

      // 3. Delete ProjectMember record
      await tx.projectMember.delete({
        where: {
          projectId_userId: {
            projectId,
            userId,
          },
        },
      });
    });

    // Audit log
    await createAuditLog({
      organizationId: project.organizationId,
      userId: session.user.id,
      action: "project.member_removed",
      entityType: "projectMember",
      entityId: targetMember.id,
      metadata: {
        projectId,
        projectName: project.name,
        userId,
        userName: user?.name || user?.email,
        role: targetMember.role,
      },
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "unknown",
      userAgent: request.headers.get("user-agent") || "unknown",
    });

    return NextResponse.json({
      success: true,
      message: `${user?.name || user?.email} removed from project`,
    });
  } catch (error) {
    console.error("Remove project member error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
