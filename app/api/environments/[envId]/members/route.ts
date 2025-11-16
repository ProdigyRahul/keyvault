import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { z } from "zod";

const addMemberSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["MEMBER", "VIEWER"]),
});

/**
 * POST /api/environments/[envId]/members
 * Add a member to an environment with specific role
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ envId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { envId } = await params;

  try {
    const body = await request.json();
    const validation = addMemberSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { userId, role } = validation.data;

    // Fetch environment with project and organization
    const environment = await prisma.environment.findUnique({
      where: { id: envId },
      include: {
        project: {
          include: {
            organization: true,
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

    // Verify target user is a member of the project (or organization)
    const targetProjectMember = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId: environment.projectId,
          userId,
        },
      },
    });

    // If not a project member, check if they're at least an org member
    const targetOrgMember = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: environment.project.organizationId,
          userId,
        },
        deletedAt: null,
      },
      include: { user: true },
    });

    if (!targetProjectMember && !targetOrgMember) {
      return NextResponse.json(
        { error: "User must be a member of the project or organization" },
        { status: 400 }
      );
    }

    // Check if already an environment member (idempotent)
    const existingMember = await prisma.environmentMember.findUnique({
      where: {
        environmentId_userId: {
          environmentId: envId,
          userId,
        },
      },
    });

    if (existingMember) {
      return NextResponse.json(
        {
          error: "User is already a member of this environment",
          member: existingMember,
        },
        { status: 400 }
      );
    }

    // Create environment member
    const environmentMember = await prisma.environmentMember.create({
      data: {
        environmentId: envId,
        userId,
        role,
        addedById: session.user.id,
      },
      include: {
        environment: true,
      },
    });

    // Get user details
    const user = targetOrgMember?.user || (await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
      },
    }));

    // Audit log
    await createAuditLog({
      organizationId: environment.project.organizationId,
      userId: session.user.id,
      action: "environment.member_added",
      entityType: "environmentMember",
      entityId: environmentMember.id,
      metadata: {
        environmentId: envId,
        environmentName: environment.name,
        projectId: environment.projectId,
        projectName: environment.project.name,
        userId,
        userName: user?.name || user?.email,
        role,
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
        ...environmentMember,
        user,
      },
    });
  } catch (error) {
    console.error("Add environment member error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/environments/[envId]/members
 * List all members of an environment
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ envId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { envId } = await params;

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

    // Check requester is a member of the organization
    const requesterMembership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: environment.project.organizationId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    if (!requesterMembership) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Fetch environment members
    const members = await prisma.environmentMember.findMany({
      where: { environmentId: envId },
      include: {
        environment: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    // Fetch user details for each member
    const membersWithUsers = await Promise.all(
      members.map(async (member) => {
        const user = await prisma.user.findUnique({
          where: { id: member.userId },
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
          },
        });

        return {
          ...member,
          user,
        };
      })
    );

    return NextResponse.json({
      members: membersWithUsers,
      total: membersWithUsers.length,
    });
  } catch (error) {
    console.error("List environment members error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
