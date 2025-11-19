import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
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

    // Complete share in transaction
    await prisma.$transaction(async (tx) => {
      // Check if UserProjectKey already exists (idempotency)
      const existing = await tx.userProjectKey.findUnique({
        where: {
          userId_projectId: {
            userId: session.user.id,
            projectId,
          },
        },
      });

      if (!existing) {
        // Create UserProjectKey only if it doesn't exist
        await tx.userProjectKey.create({
          data: {
            userId: session.user.id,
            projectId,
            wrappedProjectKey,
            wrappedKeyIV,
            kdfSalt: user.kdfSalt!, // Already checked above
          },
        });

        console.log("[CompleteShare] Created new UserProjectKey", {
          userId: session.user.id,
          projectId,
        });
      } else {
        console.log("[CompleteShare] UserProjectKey already exists (idempotent)", {
          userId: session.user.id,
          projectId,
        });
      }

      // Always mark share as claimed
      await tx.projectKeyShare.update({
        where: { id: shareId },
        data: { claimedAt: new Date() },
      });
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
