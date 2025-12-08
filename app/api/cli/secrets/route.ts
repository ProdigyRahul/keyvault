/**
 * CLI Secrets Endpoint
 * GET - Fetch encrypted secrets for CLI decryption
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { authenticateToken, isTokenAuthError, isTokenAuthSuccess } from "@/lib/auth/token-auth";
import { assertTokenAccess, TokenPermissionError } from "@/lib/auth/token-permissions";
import { createAuditLog, extractRequestMetadata, AUDIT_ACTIONS } from "@/lib/audit";
import type { ApiToken } from "@/lib/generated/prisma";
import {
  applyRateLimit,
  createRateLimitHeaders,
  createRateLimitExceededResponse
} from "@/lib/rate-limit";

/**
 * GET /api/cli/secrets - Fetch encrypted secrets
 */
export async function GET(request: NextRequest) {
  const tokenResult = await authenticateToken(request);

  let userId: string;
  let apiToken: ApiToken | null = null;

  if (isTokenAuthSuccess(tokenResult)) {
    userId = tokenResult.user.id;
    apiToken = tokenResult.token;
  } else if (isTokenAuthError(tokenResult)) {
    return NextResponse.json(
      { error: tokenResult.error, message: tokenResult.message },
      { status: 401 }
    );
  } else {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    userId = session.user.id;
  }

  // Get user's plan for rate limiting
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { currentPlan: true },
  });

  // Apply rate limiting - use token ID if available, otherwise user ID
  const rateLimitIdentifier = apiToken ? apiToken.id : userId;
  const rateLimitResult = await applyRateLimit(
    rateLimitIdentifier,
    "secret_pull",
    user?.currentPlan
  );

  if (!rateLimitResult.success) {
    return createRateLimitExceededResponse(rateLimitResult);
  }

  try {
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId");
    const environmentId = searchParams.get("environmentId");

    if (!projectId || !environmentId) {
      return NextResponse.json(
        { error: "projectId and environmentId are required" },
        { status: 400 }
      );
    }

    // Check token permissions if using token auth
    if (apiToken) {
      await assertTokenAccess(apiToken, "READ", "environment", environmentId);
    }

    // Get project with environment
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        organizationId: true,
        wrappedProjectVaultKey: true,
        wrappedProjectVaultKeyIV: true,
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Get environment
    const environment = await prisma.environment.findFirst({
      where: { id: environmentId, projectId },
      select: { id: true, name: true },
    });

    if (!environment) {
      return NextResponse.json({ error: "Environment not found" }, { status: 404 });
    }

    // Get user's project key for decryption
    // Try UserProjectKey first (for shared members)
    let projectKey: { wrappedProjectKey: string; wrappedKeyIV: string; kdfSalt: string | null } | null = null;
    let keyType: "user" | "org" = "user";

    const userProjectKey = await prisma.userProjectKey.findFirst({
      where: {
        userId,
        projectId,
        deletedAt: null,
      },
      select: {
        wrappedProjectKey: true,
        wrappedKeyIV: true,
        kdfSalt: true,
      },
    });

    if (userProjectKey) {
      projectKey = userProjectKey;
    }

    // Fallback: If no user key, try project's wrapped vault key (for creators/members)
    if (!projectKey) {
      const projectWithKey = await prisma.project.findUnique({
        where: { id: projectId },
        select: {
          wrappedProjectVaultKey: true,
          wrappedProjectVaultKeyIV: true,
        },
      });

      if (projectWithKey) {
        projectKey = {
          wrappedProjectKey: projectWithKey.wrappedProjectVaultKey,
          wrappedKeyIV: projectWithKey.wrappedProjectVaultKeyIV,
          kdfSalt: null,
        };
        keyType = "org";
      }
    }

    if (!projectKey) {
      return NextResponse.json(
        { error: "No access to project vault. You may need to complete key sharing." },
        { status: 403 }
      );
    }

    // Get secrets
    const secrets = await prisma.secret.findMany({
      where: { projectId, environmentId },
      select: {
        id: true,
        key: true,
        encryptedValue: true,
        encryptedValueIV: true,
        updatedAt: true,
      },
      orderBy: { key: "asc" },
    });

    // Audit log for CLI pull
    await createAuditLog({
      organizationId: project.organizationId,
      userId,
      action: AUDIT_ACTIONS.CLI_PULL,
      entityType: "environment",
      entityId: environmentId,
      metadata: {
        projectId,
        environmentName: environment.name,
        secretCount: secrets.length,
        tokenPrefix: apiToken?.tokenPrefix,
        permissions: apiToken?.permissions,
        scopeType: apiToken?.scopeType,
      },
      source: apiToken ? "CLI" : "WEB", // Distinguish CLI from web
      ...extractRequestMetadata(request),
    });

    const response = NextResponse.json({
      secrets,
      projectKey: {
        keyType,
        wrappedProjectKey: projectKey.wrappedProjectKey,
        wrappedKeyIV: projectKey.wrappedKeyIV,
        kdfSalt: projectKey.kdfSalt,
      },
      project: {
        id: project.id,
        organizationId: project.organizationId,
      },
      environment: {
        id: environment.id,
        name: environment.name,
      },
    });

    // Add rate limit headers
    const headers = createRateLimitHeaders(rateLimitResult);
    headers.forEach((value, key) => response.headers.set(key, value));

    return response;

  } catch (error) {
    if (error instanceof TokenPermissionError) {
      return NextResponse.json(
        { error: error.code, message: error.message },
        { status: error.status }
      );
    }
    console.error("Get CLI secrets error:", error);
    return NextResponse.json({ error: "Failed to get secrets" }, { status: 500 });
  }
}
