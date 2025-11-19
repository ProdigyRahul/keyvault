import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { z } from "zod";
import { getOrgRole } from "@/lib/rbac";

const toggleSchema = z.object({
  action: z.enum(["grant", "deny"]),
  role: z.enum(["MEMBER", "VIEWER"]).optional(),
});

/**
 * PATCH /api/projects/[projectId]/members/[userId]/environments/[environmentId]
 * Toggle environment access for a specific member
 * Requires: Org OWNER or ADMIN role
 */
export async function PATCH(
  request: NextRequest,
  {
    params,
  }: {
    params: Promise<{
      projectId: string;
      userId: string;
      environmentId: string;
    }>;
  }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId, userId, environmentId } = await params;

  try {
    const body = await request.json();
    const validation = toggleSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { action, role } = validation.data;

    // Fetch project with organization
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        name: true,
        organizationId: true,
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Check requester permission (org OWNER/ADMIN only)
    const requesterOrgRole = await getOrgRole(
      session.user.id,
      project.organizationId
    );

    if (requesterOrgRole !== "OWNER" && requesterOrgRole !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Org OWNER or ADMIN required" },
        { status: 403 }
      );
    }

    // Verify target user is a project member
    const targetProjectMember = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: { projectId, userId },
      },
      include: {
        user: {
          select: {
            name: true,
            email: true,
          },
        },
      },
    });

    if (!targetProjectMember) {
      return NextResponse.json(
        { error: "User is not a member of this project" },
        { status: 400 }
      );
    }

    // Verify environment belongs to this project
    const environment = await prisma.environment.findUnique({
      where: {
        id: environmentId,
        projectId,
      },
      select: {
        id: true,
        name: true,
      },
    });

    if (!environment) {
      return NextResponse.json(
        { error: "Environment not found in this project" },
        { status: 404 }
      );
    }

    // Toggle access
    const result = await prisma.environmentMember.upsert({
      where: {
        environmentId_userId: {
          environmentId,
          userId,
        },
      },
      update: {
        isDenied: action === "deny",
        role: action === "grant" && role ? role : undefined,
      },
      create: {
        environmentId,
        userId,
        role: role || "VIEWER",
        isDenied: action === "deny",
        addedById: session.user.id,
      },
    });

    // Create audit log
    await createAuditLog({
      organizationId: project.organizationId,
      userId: session.user.id,
      action:
        action === "grant"
          ? "environment.access_granted"
          : "environment.access_denied",
      entityType: "environmentMember",
      entityId: result.id,
      metadata: {
        projectId,
        projectName: project.name,
        environmentId,
        environmentName: environment.name,
        targetUserId: userId,
        targetUserName:
          targetProjectMember.user.name || targetProjectMember.user.email,
        action,
        role: result.role,
        isDenied: result.isDenied,
      },
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "unknown",
      userAgent: request.headers.get("user-agent") || "unknown",
    });

    return NextResponse.json({
      success: true,
      action,
      environmentId,
      userId,
      isDenied: result.isDenied,
      role: result.role,
    });
  } catch (error) {
    console.error("Toggle environment access error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
