import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { z } from "zod";

const updateMemberSchema = z.object({
  role: z.enum(["MEMBER", "VIEWER"]),
});

/**
 * PUT /api/environments/[envId]/members/[userId]
 * Change an environment member's role
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ envId: string; userId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { envId, userId } = await params;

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

    // Fetch environment with project
    const environment = await prisma.environment.findUnique({
      where: { id: envId },
      include: {
        project: true,
      },
    });

    if (!environment) {
      return NextResponse.json(
        { error: "Environment not found" },
        { status: 404 }
      );
    }

    // Check requester has permission (OWNER/ADMIN of org, or project ADMIN)
    const requesterOrgMembership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: environment.project.organizationId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    const requesterProjectMembership = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId: environment.projectId,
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
        {
          error:
            "Forbidden: Organization OWNER/ADMIN or Project ADMIN required",
        },
        { status: 403 }
      );
    }

    // Fetch target member
    const targetMember = await prisma.environmentMember.findUnique({
      where: {
        environmentId_userId: {
          environmentId: envId,
          userId,
        },
      },
    });

    if (!targetMember) {
      return NextResponse.json(
        { error: "Member not found in this environment" },
        { status: 404 }
      );
    }

    // Update role
    const oldRole = targetMember.role;
    const updatedMember = await prisma.environmentMember.update({
      where: {
        environmentId_userId: {
          environmentId: envId,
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
      organizationId: environment.project.organizationId,
      userId: session.user.id,
      action: "environment.member_role_changed",
      entityType: "environmentMember",
      entityId: updatedMember.id,
      metadata: {
        environmentId: envId,
        environmentName: environment.name,
        projectId: environment.projectId,
        projectName: environment.project.name,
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
    console.error("Update environment member role error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/environments/[envId]/members/[userId]
 * Remove a member from an environment
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ envId: string; userId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { envId, userId } = await params;

  try {
    // Fetch environment with project
    const environment = await prisma.environment.findUnique({
      where: { id: envId },
      include: {
        project: true,
      },
    });

    if (!environment) {
      return NextResponse.json(
        { error: "Environment not found" },
        { status: 404 }
      );
    }

    // Check requester has permission (OWNER/ADMIN of org, or project ADMIN)
    const requesterOrgMembership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: environment.project.organizationId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    const requesterProjectMembership = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId: environment.projectId,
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
        {
          error:
            "Forbidden: Organization OWNER/ADMIN or Project ADMIN required",
        },
        { status: 403 }
      );
    }

    // Fetch target member
    const targetMember = await prisma.environmentMember.findUnique({
      where: {
        environmentId_userId: {
          environmentId: envId,
          userId,
        },
      },
    });

    if (!targetMember) {
      return NextResponse.json(
        { error: "Member not found in this environment" },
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

    // Delete environment member
    await prisma.environmentMember.delete({
      where: {
        environmentId_userId: {
          environmentId: envId,
          userId,
        },
      },
    });

    // Audit log
    await createAuditLog({
      organizationId: environment.project.organizationId,
      userId: session.user.id,
      action: "environment.member_removed",
      entityType: "environmentMember",
      entityId: targetMember.id,
      metadata: {
        environmentId: envId,
        environmentName: environment.name,
        projectId: environment.projectId,
        projectName: environment.project.name,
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
      message: `${user?.name || user?.email} removed from environment`,
    });
  } catch (error) {
    console.error("Remove environment member error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
