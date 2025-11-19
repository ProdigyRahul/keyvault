import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { z } from "zod";

const createKeyShareSchema = z.object({
  recipientUserId: z.string(),
  rsaWrappedOrgVaultKeyB64: z.string(),
});

/**
 * POST /api/organizations/[orgId]/key-shares
 * Create a key share for a new member (OWNER or ADMIN only)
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
    const body = await request.json();
    const validation = createKeyShareSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { recipientUserId, rsaWrappedOrgVaultKeyB64 } = validation.data;

    // Check membership and permissions
    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: orgId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
    });

    if (!membership || !["OWNER", "ADMIN"].includes(membership.role)) {
      return NextResponse.json(
        { error: "Forbidden: OWNER or ADMIN required" },
        { status: 403 }
      );
    }

    // Check recipient is a member
    const recipientMembership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: orgId,
          userId: recipientUserId,
        },
        deletedAt: null,
      },
    });

    if (!recipientMembership) {
      return NextResponse.json(
        { error: "Recipient is not a member of this organization" },
        { status: 400 }
      );
    }

    // Check if recipient already has a vault key
    const existingVaultKey = await prisma.userVaultKey.findUnique({
      where: {
        userId_organizationId: {
          userId: recipientUserId,
          organizationId: orgId,
        },
      },
    });

    if (existingVaultKey && !existingVaultKey.deletedAt) {
      return NextResponse.json(
        { error: "Recipient already has access to this organization" },
        { status: 400 }
      );
    }

    // Check if there's already a pending share (idempotent)
    const existingShare = await prisma.orgKeyShare.findFirst({
      where: {
        organizationId: orgId,
        recipientUserId,
        claimedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (existingShare) {
      return NextResponse.json({
        success: true,
        alreadyExists: true,
        message: "Key share already exists",
        shareId: existingShare.id,
      });
    }

    // Verify recipient has RSA keypair
    const recipientKeyPair = await prisma.userKeyPair.findUnique({
      where: { userId: recipientUserId },
    });

    if (!recipientKeyPair) {
      return NextResponse.json(
        {
          error: "Recipient must log in to generate encryption keys first",
          action: "wait-for-keypair",
        },
        { status: 400 }
      );
    }

    // Create key share
    const keyShare = await prisma.orgKeyShare.create({
      data: {
        organizationId: orgId,
        recipientUserId,
        rsaWrappedOrgVaultKeyB64,
        createdByUserId: session.user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      },
    });

    // Audit log
    await createAuditLog({
      organizationId: orgId,
      userId: session.user.id,
      action: "member.key_share_created",
      entityType: "orgKeyShare",
      entityId: keyShare.id,
      metadata: {
        recipientUserId,
      },
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "unknown",
      userAgent: request.headers.get("user-agent") || "unknown",
    });

    return NextResponse.json({
      success: true,
      shareId: keyShare.id,
      message: "Key share created. Recipient will receive access on next login.",
    });
  } catch (error) {
    console.error("Create key share error:", error);
    return NextResponse.json(
      { error: "Failed to create key share" },
      { status: 500 }
    );
  }
}
