/**
 * CLI Status Endpoint
 * GET - Get comprehensive CLI status information
 *
 * Returns authentication status, vault session info, plan details, and usage stats.
 * Supports both session auth (web) and token auth (CLI).
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { authenticateToken, isTokenAuthError, isTokenAuthSuccess } from "@/lib/auth/token-auth";
import { getPlanLimits } from "@/lib/billing/plans";
import { getTokenLimits } from "@/lib/billing/token-limits";

interface StatusResponse {
  authentication: {
    isAuthenticated: boolean;
    userId: string;
    email: string;
    name: string | null;
    tokenId?: string;
    tokenPrefix?: string;
    tokenPermissions?: string[];
    tokenScope?: {
      type: string;
      id?: string;
      name?: string;
    };
    tokenExpiresAt?: string | null;
  };
  vault: {
    isSetup: boolean;
    kdfAlgorithm: string;
    kdfIterations: number;
  };
  plan: {
    type: string;
    isTrialActive: boolean;
    trialEndsAt: string | null;
    subscriptionStatus: string | null;
  };
  limits: {
    maxTokens: number;
    currentTokenCount: number;
    maxProjects: number;
    currentProjectCount: number;
  };
}

export async function GET(request: NextRequest): Promise<NextResponse<StatusResponse | { error: string }>> {
  // Authenticate user
  const tokenResult = await authenticateToken(request);

  let userId: string;
  let tokenInfo: { id: string; prefix: string; permissions: string[]; scopeType: string; scopeId: string | null; expiresAt: Date | null } | null = null;

  if (isTokenAuthSuccess(tokenResult)) {
    userId = tokenResult.user.id;

    // Get token details for response
    const token = await prisma.apiToken.findFirst({
      where: {
        userId: userId,
        revokedAt: null,
        tokenHash: tokenResult.token.tokenHash,
      },
      select: {
        id: true,
        tokenPrefix: true,
        permissions: true,
        scopeType: true,
        scopeId: true,
        expiresAt: true,
      },
    });

    if (token) {
      tokenInfo = {
        id: token.id,
        prefix: token.tokenPrefix,
        permissions: token.permissions,
        scopeType: token.scopeType,
        scopeId: token.scopeId,
        expiresAt: token.expiresAt,
      };
    }
  } else if (isTokenAuthError(tokenResult)) {
    return NextResponse.json(
      { error: tokenResult.error },
      { status: 401 }
    );
  } else {
    // Try session auth
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    userId = session.user.id;
  }

  try {
    // Get user info
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        hasSetMasterPassword: true,
        kdfAlgorithm: true,
        kdfIterations: true,
        currentPlan: true,
        trialEndsAt: true,
        subscriptionStatus: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Get user's organizations and projects for limits
    const orgMemberships = await prisma.organizationMember.findMany({
      where: { userId: user.id },
      select: { organizationId: true },
    });

    const orgIds = orgMemberships.map((m) => m.organizationId);

    const [projectCount, tokenCount] = await Promise.all([
      prisma.project.count({
        where: { organizationId: { in: orgIds } },
      }),
      prisma.apiToken.count({
        where: {
          userId: user.id,
          revokedAt: null,
        },
      }),
    ]);

    // Determine token scope name if scoped
    let tokenScopeName: string | undefined;
    if (tokenInfo && tokenInfo.scopeId && tokenInfo.scopeType !== "ALL") {
      if (tokenInfo.scopeType === "ORGANIZATION") {
        const org = await prisma.organization.findUnique({
          where: { id: tokenInfo.scopeId },
          select: { name: true },
        });
        tokenScopeName = org?.name;
      } else if (tokenInfo.scopeType === "PROJECT") {
        const project = await prisma.project.findUnique({
          where: { id: tokenInfo.scopeId },
          select: { name: true },
        });
        tokenScopeName = project?.name;
      } else if (tokenInfo.scopeType === "ENVIRONMENT") {
        const env = await prisma.environment.findUnique({
          where: { id: tokenInfo.scopeId },
          select: { name: true },
        });
        tokenScopeName = env?.name;
      }
    }

    // Get plan limits from centralized billing configuration
    const planLimits = getPlanLimits(user.currentPlan);
    const tokenLimits = getTokenLimits(user.currentPlan);

    // Use centralized limits instead of hardcoded values
    const limits = {
      maxTokens: tokenLimits.maxTokens,
      maxProjects: planLimits.maxProjects,
    };

    const response: StatusResponse = {
      authentication: {
        isAuthenticated: true,
        userId: user.id,
        email: user.email,
        name: user.name,
        ...(tokenInfo && {
          tokenId: tokenInfo.id,
          tokenPrefix: tokenInfo.prefix,
          tokenPermissions: tokenInfo.permissions,
          tokenScope: {
            type: tokenInfo.scopeType,
            id: tokenInfo.scopeId || undefined,
            name: tokenScopeName,
          },
          tokenExpiresAt: tokenInfo.expiresAt?.toISOString() ?? null,
        }),
      },
      vault: {
        isSetup: user.hasSetMasterPassword,
        kdfAlgorithm: user.kdfAlgorithm,
        kdfIterations: user.kdfIterations,
      },
      plan: {
        type: user.currentPlan,
        isTrialActive: user.trialEndsAt ? new Date(user.trialEndsAt) > new Date() : false,
        trialEndsAt: user.trialEndsAt?.toISOString() || null,
        subscriptionStatus: user.subscriptionStatus,
      },
      limits: {
        maxTokens: limits.maxTokens,
        currentTokenCount: tokenCount,
        maxProjects: limits.maxProjects,
        currentProjectCount: projectCount,
      },
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("CLI status error:", error);
    return NextResponse.json({ error: "Failed to get status" }, { status: 500 });
  }
}
