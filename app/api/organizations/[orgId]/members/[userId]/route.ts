import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { z } from "zod";

const updateMemberSchema = z.object({
  role: z.enum(["OWNER", "ADMIN", "MEMBER", "VIEWER"]),
});

/**
 * PUT /api/organizations/[orgId]/members/[userId]
 * Change a member's role (OWNER only)
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ orgId: string; userId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, userId } = await params;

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

    // Check requester is OWNER
    const requesterMembership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: orgId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    if (!requesterMembership || requesterMembership.role !== "OWNER") {
      return NextResponse.json(
        { error: "Forbidden: OWNER required" },
        { status: 403 }
      );
    }

    // Fetch target member
    const targetMember = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: orgId,
          userId,
        },
        deletedAt: null,
      },
    });

    if (!targetMember) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    // Prevent demoting last OWNER
    if (targetMember.role === "OWNER" && role !== "OWNER") {
      const ownerCount = await prisma.organizationMember.count({
        where: {
          organizationId: orgId,
          role: "OWNER",
          deletedAt: null,
        },
      });

      if (ownerCount <= 1) {
        return NextResponse.json(
          { error: "Cannot demote the last OWNER" },
          { status: 400 }
        );
      }
    }

    // Update role
    const oldRole = targetMember.role;
    await prisma.organizationMember.update({
      where: {
        organizationId_userId: {
          organizationId: orgId,
          userId,
        },
      },
      data: { role },
    });

    // Audit log
    await createAuditLog({
      organizationId: orgId,
      userId: session.user.id,
      action: "member.role_changed",
      entityType: "member",
      entityId: targetMember.id,
      metadata: {
        targetUserId: userId,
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
      message: `Role updated to ${role}`,
    });
  } catch (error) {
    console.error("Update member role error:", error);
    return NextResponse.json(
      { error: "Failed to update member role" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/organizations/[orgId]/members/[userId]
 * Remove a member from the organization
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ orgId: string; userId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, userId } = await params;

  try {
    // Check requester permissions
    const requesterMembership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: orgId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    if (!requesterMembership) {
      return NextResponse.json(
        { error: "You are not a member of this organization" },
        { status: 403 }
      );
    }

    // Fetch target member
    const targetMember = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: orgId,
          userId,
        },
        deletedAt: null,
      },
    });

    if (!targetMember) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    // Permission check: OWNER can remove anyone, ADMIN can remove MEMBER/VIEWER only
    if (requesterMembership.role === "OWNER") {
      // OWNER can remove anyone except last OWNER
      if (targetMember.role === "OWNER") {
        const ownerCount = await prisma.organizationMember.count({
          where: {
            organizationId: orgId,
            role: "OWNER",
            deletedAt: null,
          },
        });

        if (ownerCount <= 1) {
          return NextResponse.json(
            { error: "Cannot remove the last OWNER" },
            { status: 400 }
          );
        }
      }
    } else if (requesterMembership.role === "ADMIN") {
      // ADMIN can only remove MEMBER/VIEWER
      if (["OWNER", "ADMIN"].includes(targetMember.role)) {
        return NextResponse.json(
          { error: "ADMIN can only remove MEMBER or VIEWER" },
          { status: 403 }
        );
      }
    } else {
      return NextResponse.json(
        { error: "Forbidden: OWNER or ADMIN required" },
        { status: 403 }
      );
    }

    // Soft-delete member in transaction
    await prisma.$transaction(async (tx) => {
      // Soft-delete OrganizationMember
      await tx.organizationMember.update({
        where: {
          organizationId_userId: {
            organizationId: orgId,
            userId,
          },
        },
        data: {
          deletedAt: new Date(),
          deletedById: session.user.id,
        },
      });

      // Soft-delete UserVaultKey
      await tx.userVaultKey.updateMany({
        where: {
          userId,
          organizationId: orgId,
        },
        data: {
          deletedAt: new Date(),
        },
      });

      // CASCADE: Delete ProjectMember records
      await tx.projectMember.deleteMany({
        where: {
          userId,
          project: {
            organizationId: orgId,
          },
        },
      });

      // CASCADE: Delete EnvironmentMember records
      await tx.environmentMember.deleteMany({
        where: {
          userId,
          environment: {
            project: {
              organizationId: orgId,
            },
          },
        },
      });
    });

    // Audit log
    await createAuditLog({
      organizationId: orgId,
      userId: session.user.id,
      action: "member.removed",
      entityType: "member",
      entityId: targetMember.id,
      metadata: {
        removedUserId: userId,
        removedUserRole: targetMember.role,
        reason: "admin_action",
      },
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "unknown",
      userAgent: request.headers.get("user-agent") || "unknown",
    });

    return NextResponse.json({
      success: true,
      message: "Member removed successfully",
    });
  } catch (error) {
    console.error("Remove member error:", error);
    return NextResponse.json(
      { error: "Failed to remove member" },
      { status: 500 }
    );
  }
}
