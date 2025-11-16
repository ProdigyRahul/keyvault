import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { z } from "zod";

const addMemberSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["ADMIN", "MEMBER", "VIEWER"]),
});

/**
 * POST /api/projects/[projectId]/members
 * Add a member to a project with specific role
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
    const validation = addMemberSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { userId, role } = validation.data;

    // Fetch project with organization
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: { organization: true },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Check requester has permission (OWNER or ADMIN of organization)
    const requesterMembership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: project.organizationId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    if (
      !requesterMembership ||
      !["OWNER", "ADMIN"].includes(requesterMembership.role)
    ) {
      return NextResponse.json(
        { error: "Forbidden: OWNER or ADMIN required" },
        { status: 403 }
      );
    }

    // Verify target user is a member of the organization
    const targetOrgMember = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: project.organizationId,
          userId,
        },
        deletedAt: null,
      },
      include: { user: true },
    });

    if (!targetOrgMember) {
      return NextResponse.json(
        { error: "User is not a member of this organization" },
        { status: 400 }
      );
    }

    // Check if already a project member (idempotent)
    const existingMember = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId,
        },
      },
    });

    if (existingMember) {
      return NextResponse.json(
        {
          error: "User is already a member of this project",
          member: existingMember,
        },
        { status: 400 }
      );
    }

    // Create project member
    const projectMember = await prisma.projectMember.create({
      data: {
        projectId,
        userId,
        role,
        addedById: session.user.id,
      },
      include: {
        project: true,
      },
    });

    // Audit log
    await createAuditLog({
      organizationId: project.organizationId,
      userId: session.user.id,
      action: "project.member_added",
      entityType: "projectMember",
      entityId: projectMember.id,
      metadata: {
        projectId,
        projectName: project.name,
        userId,
        userName: targetOrgMember.user.name || targetOrgMember.user.email,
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
        ...projectMember,
        user: {
          id: targetOrgMember.user.id,
          name: targetOrgMember.user.name,
          email: targetOrgMember.user.email,
          image: targetOrgMember.user.image,
        },
      },
    });
  } catch (error) {
    console.error("Add project member error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/projects/[projectId]/members
 * List all members of a project
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await params;

  try {
    // Fetch project with organization
    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Check requester is a member of the organization
    const requesterMembership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: project.organizationId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    if (!requesterMembership) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Fetch project members
    const members = await prisma.projectMember.findMany({
      where: { projectId },
      include: {
        project: {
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
    console.error("List project members error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
