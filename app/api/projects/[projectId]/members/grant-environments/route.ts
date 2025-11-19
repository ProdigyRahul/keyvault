import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { z } from "zod";
import { getOrgRole } from "@/lib/rbac";

const grantSchema = z.object({
  userId: z.string().min(1),
  environmentIds: z.array(z.string()).min(1, "At least one environment required"),
  role: z.enum(["MEMBER", "VIEWER"]),
});

/**
 * POST /api/projects/[projectId]/members/grant-environments
 * Grant environment access to a project member
 * Requires: Org OWNER or ADMIN role
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await params;

  try {
    const body = await request.json();
    const validation = grantSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { userId, environmentIds, role } = validation.data;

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

    // Verify all environments belong to this project
    const environments = await prisma.environment.findMany({
      where: {
        id: { in: environmentIds },
        projectId,
      },
      select: {
        id: true,
        name: true,
      },
    });

    if (environments.length !== environmentIds.length) {
      return NextResponse.json(
        { error: "One or more environments not found in this project" },
        { status: 400 }
      );
    }

    // Grant access in transaction (upsert to handle duplicates)
    const results = await prisma.$transaction(async (tx) => {
      const granted = [];

      for (const envId of environmentIds) {
        const envMember = await tx.environmentMember.upsert({
          where: {
            environmentId_userId: {
              environmentId: envId,
              userId,
            },
          },
          update: {
            role, // Update role if already exists
          },
          create: {
            environmentId: envId,
            userId,
            role,
            addedById: session.user.id,
          },
        });

        granted.push(envMember);
      }

      return granted;
    });

    // Create audit log
    await createAuditLog({
      organizationId: project.organizationId,
      userId: session.user.id,
      action: "environment.bulk_access_granted",
      entityType: "environmentMember",
      entityId: projectId,
      metadata: {
        projectId,
        projectName: project.name,
        targetUserId: userId,
        targetUserName:
          targetProjectMember.user.name || targetProjectMember.user.email,
        environmentIds,
        environmentNames: environments.map((e) => e.name),
        role,
        count: results.length,
      },
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "unknown",
      userAgent: request.headers.get("user-agent") || "unknown",
    });

    return NextResponse.json({
      success: true,
      granted: results.length,
      environmentIds,
    });
  } catch (error) {
    console.error("Grant environment access error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
