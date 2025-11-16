import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { z } from "zod";

const completeKeyShareSchema = z.object({
  wrappedVaultKey: z.string(),
  wrappedKeyIV: z.string(),
});

/**
 * POST /api/organizations/[orgId]/key-shares/[shareId]/complete
 * Finalize key share (create UserVaultKey)
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orgId: string; shareId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId, shareId } = await params;

  try {
    const body = await request.json();
    const validation = completeKeyShareSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { wrappedVaultKey, wrappedKeyIV } = validation.data;

    // Fetch key share
    const keyShare = await prisma.orgKeyShare.findUnique({
      where: { id: shareId },
    });

    if (!keyShare) {
      return NextResponse.json(
        { error: "Key share not found" },
        { status: 404 }
      );
    }

    if (keyShare.organizationId !== orgId) {
      return NextResponse.json(
        { error: "Key share does not belong to this organization" },
        { status: 400 }
      );
    }

    if (keyShare.recipientUserId !== session.user.id) {
      return NextResponse.json(
        { error: "This key share is not for you" },
        { status: 403 }
      );
    }

    if (keyShare.claimedAt) {
      return NextResponse.json({
        success: true,
        alreadyClaimed: true,
        message: "Key share already finalized",
      });
    }

    if (keyShare.expiresAt < new Date()) {
      return NextResponse.json(
        { error: "Key share has expired" },
        { status: 400 }
      );
    }

    // Check if UserVaultKey already exists (idempotent)
    const existingVaultKey = await prisma.userVaultKey.findUnique({
      where: {
        userId_organizationId: {
          userId: session.user.id,
          organizationId: orgId,
        },
      },
    });

    if (existingVaultKey && !existingVaultKey.deletedAt) {
      // Already finalized, mark share as claimed
      await prisma.orgKeyShare.update({
        where: { id: shareId },
        data: { claimedAt: new Date() },
      });

      return NextResponse.json({
        success: true,
        alreadyClaimed: true,
        message: "You already have access to this organization",
      });
    }

    // Fetch user's KDF params
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { kdfSalt: true, kdfAlgorithm: true, kdfIterations: true },
    });

    if (!user || !user.kdfSalt) {
      return NextResponse.json(
        { error: "User not found or missing KDF parameters" },
        { status: 404 }
      );
    }

    // Transaction: Create UserVaultKey + mark share as claimed
    const result = await prisma.$transaction(async (tx) => {
      const userVaultKey = await tx.userVaultKey.create({
        data: {
          userId: session.user.id,
          organizationId: orgId,
          wrappedVaultKey,
          wrappedKeyIV,
          kdfSalt: user.kdfSalt!, // Non-null assertion safe due to check above
          kdfAlgorithm: user.kdfAlgorithm,
          kdfIterations: user.kdfIterations,
        },
      });

      await tx.orgKeyShare.update({
        where: { id: shareId },
        data: { claimedAt: new Date() },
      });

      return userVaultKey;
    });

    // Audit log
    await createAuditLog({
      organizationId: orgId,
      userId: session.user.id,
      action: "member.vault_key_finalized",
      entityType: "userVaultKey",
      entityId: result.id,
      metadata: {
        keyShareId: shareId,
      },
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "unknown",
      userAgent: request.headers.get("user-agent") || "unknown",
    });

    return NextResponse.json({
      success: true,
      message: "Access granted! You can now view and manage secrets.",
      userVaultKey: {
        id: result.id,
        organizationId: result.organizationId,
      },
    });
  } catch (error) {
    console.error("Complete key share error:", error);
    return NextResponse.json(
      { error: "Failed to complete key share" },
      { status: 500 }
    );
  }
}
