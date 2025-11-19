import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";

/**
 * POST /api/organizations/[orgId]/members/me/leave
 * Leave an organization voluntarily
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orgId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await params;

  try {
    // Check membership
    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: orgId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    if (!membership) {
      return NextResponse.json(
        { error: "You are not a member of this organization" },
        { status: 404 }
      );
    }

    // Prevent last OWNER from leaving
    if (membership.role === "OWNER") {
      const ownerCount = await prisma.organizationMember.count({
        where: {
          organizationId: orgId,
          role: "OWNER",
          deletedAt: null,
        },
      });

      if (ownerCount <= 1) {
        return NextResponse.json(
          {
            error:
              "You are the last OWNER. Transfer ownership or delete the organization before leaving.",
          },
          { status: 400 }
        );
      }
    }

    // Soft-delete member in transaction
    await prisma.$transaction(async (tx) => {
      // Soft-delete OrganizationMember
      await tx.organizationMember.update({
        where: {
          organizationId_userId: {
            organizationId: orgId,
            userId: session.user.id,
          },
        },
        data: {
          deletedAt: new Date(),
          deletedById: session.user.id, // Self-removal
        },
      });

      // Soft-delete UserVaultKey
      await tx.userVaultKey.updateMany({
        where: {
          userId: session.user.id,
          organizationId: orgId,
        },
        data: {
          deletedAt: new Date(),
        },
      });

      // CASCADE: Delete ProjectMember records
      await tx.projectMember.deleteMany({
        where: {
          userId: session.user.id,
          project: {
            organizationId: orgId,
          },
        },
      });

      // CASCADE: Delete EnvironmentMember records
      await tx.environmentMember.deleteMany({
        where: {
          userId: session.user.id,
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
      action: "member.left",
      entityType: "member",
      entityId: membership.id,
      metadata: {
        reason: "voluntary",
      },
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "unknown",
      userAgent: request.headers.get("user-agent") || "unknown",
    });

    return NextResponse.json({
      success: true,
      message: "You have left the organization",
    });
  } catch (error) {
    console.error("Leave organization error:", error);
    return NextResponse.json(
      { error: "Failed to leave organization" },
      { status: 500 }
    );
  }
}
