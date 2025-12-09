/**
 * CLI Secrets Push Endpoint
 * POST - Push secrets from CLI with conflict detection
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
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

const pushSecretsSchema = z.object({
  projectId: z.string(),
  environmentId: z.string(),
  secrets: z.array(z.object({
    id: z.string(), // Required for AAD binding - CLI generates ID used in encryption
    key: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,49}$/),
    encryptedValue: z.string(),
    encryptedValueIV: z.string(),
    expectedUpdatedAt: z.string().datetime().optional().nullable(), // For conflict detection
  })),
});

/**
 * POST /api/cli/secrets/push - Push secrets from CLI
 */
export async function POST(request: NextRequest) {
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
    "secret_push",
    user?.currentPlan
  );

  if (!rateLimitResult.success) {
    return createRateLimitExceededResponse(rateLimitResult);
  }

  try {
    const body = await request.json();
    const validation = pushSecretsSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { projectId, environmentId, secrets } = validation.data;

    // Check token permissions if using token auth
    if (apiToken) {
      await assertTokenAccess(apiToken, "WRITE", "environment", environmentId);
    }

    // Get project
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, organizationId: true },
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

    // Check for conflicts
    const conflicts: Array<{
      key: string;
      reason: string;
      remoteUpdatedAt: Date;
    }> = [];

    let created = 0;
    let updated = 0;

    for (const secret of secrets) {
      // First, check if a secret with this ID already exists
      const existingById = await prisma.secret.findUnique({
        where: { id: secret.id },
        select: { updatedAt: true, key: true },
      });

      if (existingById) {
        // Secret with this ID exists - update it (conflict check if needed)
        if (secret.expectedUpdatedAt) {
          const expectedDate = new Date(secret.expectedUpdatedAt);
          if (existingById.updatedAt > expectedDate) {
            conflicts.push({
              key: secret.key,
              reason: "Remote was modified since last pull",
              remoteUpdatedAt: existingById.updatedAt,
            });
            continue;
          }
        }

        await prisma.secret.update({
          where: { id: secret.id },
          data: {
            encryptedValue: secret.encryptedValue,
            encryptedValueIV: secret.encryptedValueIV,
          },
        });
        updated++;
      } else {
        // No secret with this ID - check if key already exists in this environment
        const existingByKey = await prisma.secret.findUnique({
          where: {
            projectId_environmentId_key: {
              projectId,
              environmentId,
              key: secret.key,
            },
          },
          select: { id: true, updatedAt: true },
        });

        if (existingByKey) {
          // Key exists but with different ID - this is a conflict
          // The CLI should have used the existing ID from the pull
          conflicts.push({
            key: secret.key,
            reason: "Secret key already exists with different ID. Run 'kv pull' first to sync.",
            remoteUpdatedAt: existingByKey.updatedAt,
          });
          continue;
        }

        // Create new secret with CLI-provided ID (required for AAD binding)
        await prisma.secret.create({
          data: {
            id: secret.id,
            key: secret.key,
            encryptedValue: secret.encryptedValue,
            encryptedValueIV: secret.encryptedValueIV,
            projectId,
            environmentId,
            createdById: userId,
          },
        });
        created++;
      }
    }

    // Audit log for CLI push
    await createAuditLog({
      organizationId: project.organizationId,
      userId,
      action: AUDIT_ACTIONS.CLI_PUSH,
      entityType: "environment",
      entityId: environmentId,
      metadata: {
        projectId,
        environmentName: environment.name,
        created,
        updated,
        conflicts: conflicts.length,
        tokenPrefix: apiToken?.tokenPrefix,
        permissions: apiToken?.permissions,
        scopeType: apiToken?.scopeType,
      },
      source: apiToken ? "CLI" : "WEB", // Distinguish CLI from web
      ...extractRequestMetadata(request),
    });

    const response = NextResponse.json({
      success: true,
      created,
      updated,
      conflicts,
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
    console.error("Push CLI secrets error:", error);
    return NextResponse.json({ error: "Failed to push secrets" }, { status: 500 });
  }
}
