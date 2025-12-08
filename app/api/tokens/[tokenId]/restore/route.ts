/**
 * Token Restore
 * PATCH - Restore a revoked token (re-enable it)
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog, extractRequestMetadata, AUDIT_ACTIONS } from "@/lib/audit";
import { getTokenUsage } from "@/lib/billing/token-limits";

interface RouteParams {
  params: Promise<{ tokenId: string }>;
}

/**
 * PATCH /api/tokens/[tokenId]/restore - Restore a revoked token
 */
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { tokenId } = await params;

  try {
    // Find token and verify ownership
    const token = await prisma.apiToken.findUnique({
      where: { id: tokenId },
      select: {
        id: true,
        userId: true,
        name: true,
        tokenPrefix: true,
        revokedAt: true,
        expiresAt: true,
      },
    });

    if (!token) {
      return NextResponse.json({ error: "Token not found" }, { status: 404 });
    }

    if (token.userId !== session.user.id) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Token must be revoked to restore
    if (!token.revokedAt) {
      return NextResponse.json(
        { error: "Token is not revoked" },
        { status: 400 }
      );
    }

    // Check if token has expired
    if (token.expiresAt && new Date(token.expiresAt) < new Date()) {
      return NextResponse.json(
        { error: "Cannot restore an expired token" },
        { status: 400 }
      );
    }

    // Check if user would exceed token limit after restore
    const usage = await getTokenUsage(session.user.id);
    if (usage.maxTokens !== -1 && usage.currentCount >= usage.maxTokens) {
      return NextResponse.json(
        {
          error: `Cannot restore token: You've reached your limit of ${usage.maxTokens} active tokens on the ${usage.planName} plan. Revoke other tokens or upgrade your plan.`,
          code: "token_limit_exceeded",
        },
        { status: 403 }
      );
    }

    // Restore the token
    await prisma.apiToken.update({
      where: { id: tokenId },
      data: { revokedAt: null },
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
        action: AUDIT_ACTIONS.TOKEN_RESTORED,
        entityType: "api_token",
        entityId: tokenId,
        metadata: {
          tokenPrefix: token.tokenPrefix,
          tokenName: token.name,
        },
        source: "WEB",
        ...extractRequestMetadata(request),
      });
    }

    return NextResponse.json({
      success: true,
      message: "Token restored successfully",
    });
  } catch (error) {
    console.error("Restore token error:", error);
    return NextResponse.json(
      { error: "Failed to restore token" },
      { status: 500 }
    );
  }
}
