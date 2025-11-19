import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { z } from "zod";

const completeShareSchema = z.object({
  wrappedProjectKey: z.string().min(1), // Project key re-wrapped with user's personal vault key
  wrappedKeyIV: z.string().min(1),
});

/**
 * POST /api/projects/[projectId]/key-shares/[shareId]/complete
 * Complete project key share claim (recipient finalizes)
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string; shareId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId, shareId } = await params;

  try {
    const body = await request.json();
    const validation = completeShareSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { wrappedProjectKey, wrappedKeyIV } = validation.data;

    // Fetch project for audit logging
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, name: true, organizationId: true },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Get user's KDF salt
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { kdfSalt: true },
    });

    if (!user?.kdfSalt) {
      return NextResponse.json(
        { error: "User vault not set up" },
        { status: 400 }
      );
    }

    // Verify key share exists and is for this user
    const keyShare = await prisma.projectKeyShare.findFirst({
      where: {
        id: shareId,
        projectId,
        recipientUserId: session.user.id,
        claimedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (!keyShare) {
      return NextResponse.json(
        { error: "Key share not found or already claimed" },
        { status: 404 }
      );
    }

    // Verify user is still a project member (defensive check)
    const projectMember = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId: session.user.id,
        },
      },
    });

    if (!projectMember) {
      return NextResponse.json(
        { error: "User is not a member of this project" },
        { status: 403 }
      );
    }

    // Complete share in transaction (using upsert to handle race conditions)
    const result = await prisma.$transaction(async (tx) => {
      // Upsert UserProjectKey (atomic operation, handles concurrent requests)
      const userProjectKey = await tx.userProjectKey.upsert({
        where: {
          userId_projectId: {
            userId: session.user.id,
            projectId,
          },
        },
        update: {
          // No-op on conflict - key already exists
          // Update timestamp to satisfy Prisma's requirement
          updatedAt: new Date(),
        },
        create: {
          userId: session.user.id,
          projectId,
          wrappedProjectKey,
          wrappedKeyIV,
          kdfSalt: user.kdfSalt!, // Already checked above
        },
      });

      // Always mark share as claimed
      await tx.projectKeyShare.update({
        where: { id: shareId },
        data: { claimedAt: new Date() },
      });

      return userProjectKey;
    });

    // Audit log for security tracking
    await createAuditLog({
      organizationId: project.organizationId,
      userId: session.user.id,
      action: "project.key_share_completed",
      entityType: "userProjectKey",
      entityId: result.id,
      metadata: {
        projectId,
        projectName: project.name,
        shareId,
      },
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "unknown",
      userAgent: request.headers.get("user-agent") || "unknown",
    });

    return NextResponse.json({
      success: true,
      message: "Project key share completed",
    });
  } catch (error) {
    console.error("Complete project key share error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
