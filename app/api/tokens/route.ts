/**
 * API Token Management
 * GET - List user's tokens
 * POST - Create new token
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { generateApiToken } from "@/lib/crypto/tokens";
import { validateTokenCreation, getTokenUsage } from "@/lib/billing/token-limits";
import { createAuditLog, extractRequestMetadata, AUDIT_ACTIONS } from "@/lib/audit";
import {
  applyRateLimit,
  createRateLimitHeaders,
  createRateLimitExceededResponse
} from "@/lib/rate-limit";

// Zod schemas
const createTokenSchema = z.object({
  name: z.string().min(1).max(100),
  permissions: z.array(z.enum(["READ", "WRITE", "ADMIN"])).min(1),
  scopeType: z.enum(["ALL", "ORGANIZATION", "PROJECT", "ENVIRONMENT"]),
  scopeId: z.string().optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
});

/**
 * GET /api/tokens - List user's API tokens
 */
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Get user's plan for rate limiting
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { currentPlan: true },
  });

  // Apply rate limiting (uses token_creation limits for consistency)
  const rateLimitResult = await applyRateLimit(
    session.user.id,
    "token_creation",
    user?.currentPlan
  );

  if (!rateLimitResult.success) {
    return createRateLimitExceededResponse(rateLimitResult);
  }

  try {
    const tokens = await prisma.apiToken.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        tokenPrefix: true,
        permissions: true,
        scopeType: true,
        scopeId: true,
        expiresAt: true,
        lastUsedAt: true,
        lastUsedSource: true,
        usageCount: true,
        revokedAt: true,
        createdAt: true,
      },
    });

    // Add computed fields and resolve scope names
    const tokensWithMeta = await Promise.all(
      tokens.map(async (token) => {
        let scopeName: string | null = null;

        if (token.scopeId) {
          if (token.scopeType === "ORGANIZATION") {
            const org = await prisma.organization.findUnique({
              where: { id: token.scopeId },
              select: { name: true },
            });
            scopeName = org?.name || null;
          } else if (token.scopeType === "PROJECT") {
            const project = await prisma.project.findUnique({
              where: { id: token.scopeId },
              select: { name: true },
            });
            scopeName = project?.name || null;
          } else if (token.scopeType === "ENVIRONMENT") {
            const env = await prisma.environment.findUnique({
              where: { id: token.scopeId },
              select: { name: true },
            });
            scopeName = env?.name || null;
          }
        }

        return {
          ...token,
          scopeName,
          isExpired: token.expiresAt ? token.expiresAt < new Date() : false,
          isRevoked: !!token.revokedAt,
        };
      })
    );

    // Get usage info for UI
    const usage = await getTokenUsage(session.user.id);

    const response = NextResponse.json({
      tokens: tokensWithMeta,
      usage,
    });

    // Add rate limit headers
    const headers = createRateLimitHeaders(rateLimitResult);
    headers.forEach((value, key) => response.headers.set(key, value));

    return response;
  } catch (error) {
    console.error("List tokens error:", error);
    return NextResponse.json({ error: "Failed to list tokens" }, { status: 500 });
  }
}

/**
 * POST /api/tokens - Create new API token
 */
export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Get user's plan for rate limiting
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { currentPlan: true },
  });

  // Apply rate limiting
  const rateLimitResult = await applyRateLimit(
    session.user.id,
    "token_creation",
    user?.currentPlan
  );

  if (!rateLimitResult.success) {
    return createRateLimitExceededResponse(rateLimitResult);
  }

  try {
    const body = await request.json();
    const validation = createTokenSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { name, permissions, scopeType, scopeId, expiresAt } = validation.data;

    // Validate scope requires scopeId (except for ALL)
    if (scopeType !== "ALL" && !scopeId) {
      return NextResponse.json(
        { error: "scopeId is required for non-ALL scope types" },
        { status: 400 }
      );
    }

    // Validate user has access to the specified scope (defense-in-depth)
    if (scopeType !== "ALL" && scopeId) {
      let hasAccess = false;

      if (scopeType === "ORGANIZATION") {
        const membership = await prisma.organizationMember.findFirst({
          where: { userId: session.user.id, organizationId: scopeId, deletedAt: null },
        });
        hasAccess = !!membership;
      } else if (scopeType === "PROJECT") {
        const project = await prisma.project.findUnique({
          where: { id: scopeId },
          select: { organizationId: true },
        });
        if (project) {
          const membership = await prisma.organizationMember.findFirst({
            where: { userId: session.user.id, organizationId: project.organizationId, deletedAt: null },
          });
          hasAccess = !!membership;
        }
      } else if (scopeType === "ENVIRONMENT") {
        const environment = await prisma.environment.findUnique({
          where: { id: scopeId },
          include: { project: { select: { organizationId: true } } },
        });
        if (environment) {
          const membership = await prisma.organizationMember.findFirst({
            where: { userId: session.user.id, organizationId: environment.project.organizationId, deletedAt: null },
          });
          hasAccess = !!membership;
        }
      }

      if (!hasAccess) {
        return NextResponse.json(
          { error: "You don't have access to the specified scope", code: "scope_access_denied" },
          { status: 403 }
        );
      }
    }

    // Validate against plan limits
    const limitValidation = await validateTokenCreation(session.user.id, {
      scopeType,
      permissions,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
    });

    if (!limitValidation.valid) {
      return NextResponse.json(
        {
          error: limitValidation.error,
          code: limitValidation.code,
          upgradeRequired: true
        },
        { status: 403 }
      );
    }

    // Get user's org for audit log
    const userOrg = await prisma.organizationMember.findFirst({
      where: { userId: session.user.id, deletedAt: null },
      select: { organizationId: true },
    });

    // Generate token
    const { token, prefix, hash } = generateApiToken();

    // Create token in database
    const apiToken = await prisma.apiToken.create({
      data: {
        userId: session.user.id,
        name,
        tokenPrefix: prefix,
        tokenHash: hash,
        permissions,
        scopeType,
        scopeId: scopeId || null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      },
    });

    // Audit log
    if (userOrg) {
      await createAuditLog({
        organizationId: userOrg.organizationId,
        userId: session.user.id,
        action: AUDIT_ACTIONS.TOKEN_CREATED,
        entityType: "api_token",
        entityId: apiToken.id,
        metadata: {
          tokenPrefix: prefix,
          permissions,
          scopeType,
          scopeId,
          expiresAt,
        },
        source: "WEB",
        ...extractRequestMetadata(request),
      });
    } else {
      console.warn(`Token created without audit log: user ${session.user.id} has no organization membership`);
    }

    // Return the full token (ONLY TIME IT'S EVER RETURNED)
    const response = NextResponse.json({
      id: apiToken.id,
      name: apiToken.name,
      token, // Full token - shown only once!
      tokenPrefix: prefix,
      permissions: apiToken.permissions,
      scopeType: apiToken.scopeType,
      scopeId: apiToken.scopeId,
      expiresAt: apiToken.expiresAt,
      createdAt: apiToken.createdAt,
    }, { status: 201 });

    // Add rate limit headers
    const headers = createRateLimitHeaders(rateLimitResult);
    headers.forEach((value, key) => response.headers.set(key, value));

    return response;

  } catch (error) {
    console.error("Create token error:", error);
    return NextResponse.json({ error: "Failed to create token" }, { status: 500 });
  }
}
