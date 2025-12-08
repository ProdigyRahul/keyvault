/**
 * Token Rotation
 * POST - Rotate token (revoke old, create new with same settings)
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { generateApiToken } from "@/lib/crypto/tokens";
import { createAuditLog, extractRequestMetadata, AUDIT_ACTIONS } from "@/lib/audit";

interface RouteParams {
  params: Promise<{ tokenId: string }>;
}

const rotateSchema = z.object({
  reason: z.enum(["scheduled_rotation", "suspected_compromise", "user_requested"]).optional(),
});

/**
 * POST /api/tokens/[tokenId]/rotate - Rotate a token
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { tokenId } = await params;

  try {
    const body = await request.json().catch(() => ({}));
    const { reason } = rotateSchema.parse(body);

    // Find existing token and verify ownership
    const existingToken = await prisma.apiToken.findUnique({
      where: { id: tokenId },
    });

    if (!existingToken) {
      return NextResponse.json({ error: "Token not found" }, { status: 404 });
    }

    if (existingToken.userId !== session.user.id) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    if (existingToken.revokedAt) {
      return NextResponse.json({ error: "Cannot rotate a revoked token" }, { status: 400 });
    }

    // Generate new token
    const { token: newRawToken, prefix: newPrefix, hash: newHash } = generateApiToken();

    // Transaction: revoke old, create new
    const [revokedToken, newToken] = await prisma.$transaction([
      prisma.apiToken.update({
        where: { id: existingToken.id },
        data: { revokedAt: new Date() },
      }),
      prisma.apiToken.create({
        data: {
          userId: session.user.id,
          name: existingToken.name,
          tokenPrefix: newPrefix,
          tokenHash: newHash,
          permissions: existingToken.permissions,
          scopeType: existingToken.scopeType,
          scopeId: existingToken.scopeId,
          expiresAt: existingToken.expiresAt,
        },
      }),
    ]);

    // Get org for audit log
    const userOrg = await prisma.organizationMember.findFirst({
      where: { userId: session.user.id, deletedAt: null },
      select: { organizationId: true },
    });

    // Audit log
    if (userOrg) {
      await createAuditLog({
        organizationId: userOrg.organizationId,
        userId: session.user.id,
        action: AUDIT_ACTIONS.TOKEN_ROTATED,
        entityType: "api_token",
        entityId: newToken.id,
        metadata: {
          oldTokenId: existingToken.id,
          oldTokenPrefix: existingToken.tokenPrefix,
          newTokenPrefix: newPrefix,
          reason: reason || "user_requested",
        },
        source: "WEB", // Token rotated via web dashboard
        ...extractRequestMetadata(request),
      });
    }

    return NextResponse.json({
      id: newToken.id,
      name: newToken.name,
      token: newRawToken, // Full token - shown only once!
      tokenPrefix: newPrefix,
      permissions: newToken.permissions,
      scopeType: newToken.scopeType,
      scopeId: newToken.scopeId,
      expiresAt: newToken.expiresAt,
      createdAt: newToken.createdAt,
      rotatedFrom: {
        id: existingToken.id,
        tokenPrefix: existingToken.tokenPrefix,
        revokedAt: revokedToken.revokedAt,
      },
    });

  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.format() },
        { status: 400 }
      );
    }
    console.error("Rotate token error:", error);
    return NextResponse.json({ error: "Failed to rotate token" }, { status: 500 });
  }
}
