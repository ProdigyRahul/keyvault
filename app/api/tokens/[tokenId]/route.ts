/**
 * Single Token Operations
 * DELETE - Revoke token (soft-delete)
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog, extractRequestMetadata, AUDIT_ACTIONS } from "@/lib/audit";
import {
  applyRateLimit,
  createRateLimitHeaders,
  createRateLimitExceededResponse
} from "@/lib/rate-limit";

interface RouteParams {
  params: Promise<{ tokenId: string }>;
}

/**
 * DELETE /api/tokens/[tokenId] - Revoke a token
 */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Get user's plan for rate limiting
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { currentPlan: true },
  });

  // Apply rate limiting (uses token_creation limits as they have similar risk profiles)
  const rateLimitResult = await applyRateLimit(
    session.user.id,
    "token_creation",
    user?.currentPlan
  );

  if (!rateLimitResult.success) {
    return createRateLimitExceededResponse(rateLimitResult);
  }

  const { tokenId } = await params;

  try {
    // Find token and verify ownership
    const token = await prisma.apiToken.findUnique({
      where: { id: tokenId },
      select: {
        id: true,
        userId: true,
        tokenPrefix: true,
        revokedAt: true,
      },
    });

    if (!token) {
      return NextResponse.json({ error: "Token not found" }, { status: 404 });
    }

    if (token.userId !== session.user.id) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    if (token.revokedAt) {
      return NextResponse.json({ error: "Token already revoked" }, { status: 400 });
    }

    // Soft delete
    const revokedAt = new Date();
    await prisma.apiToken.update({
      where: { id: tokenId },
      data: { revokedAt },
    });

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
        action: AUDIT_ACTIONS.TOKEN_REVOKED,
        entityType: "api_token",
        entityId: tokenId,
        metadata: {
          tokenPrefix: token.tokenPrefix,
          reason: "user_revoked",
        },
        source: "WEB",
        ...extractRequestMetadata(request),
      });
    } else {
      console.warn(`Token revoked without audit log: user ${session.user.id} has no organization membership`);
    }

    const response = NextResponse.json({
      success: true,
      message: "Token revoked",
      revokedAt,
    });

    // Add rate limit headers
    const headers = createRateLimitHeaders(rateLimitResult);
    headers.forEach((value, key) => response.headers.set(key, value));

    return response;

  } catch (error) {
    console.error("Revoke token error:", error);
    return NextResponse.json({ error: "Failed to revoke token" }, { status: 500 });
  }
}
