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
    id: z.string().optional().nullable(), // Null for new secrets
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

    // Get project first (needed for authorization check)
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, organizationId: true },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Authorization check
    if (apiToken) {
      await assertTokenAccess(apiToken, "WRITE", "environment", environmentId);
    } else {
      // Session auth - verify user is a member of the project's organization
      const membership = await prisma.organizationMember.findFirst({
        where: {
          userId,
          organizationId: project.organizationId,
          deletedAt: null,
        },
      });
      if (!membership) {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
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
      if (secret.id) {
        // Existing secret - verify ownership and check for conflicts
        const existing = await prisma.secret.findUnique({
          where: { id: secret.id },
          select: { updatedAt: true, key: true, projectId: true, environmentId: true },
        });

        // Verify secret belongs to the specified project/environment (prevent cross-project attacks)
        if (!existing || existing.projectId !== projectId || existing.environmentId !== environmentId) {
          conflicts.push({
            key: secret.key,
            reason: "Secret not found or does not belong to this project/environment",
            remoteUpdatedAt: new Date(),
          });
          continue;
        }

        if (secret.expectedUpdatedAt) {
          const expectedDate = new Date(secret.expectedUpdatedAt);
          if (existing.updatedAt > expectedDate) {
            conflicts.push({
              key: secret.key,
              reason: "Remote was modified since last pull",
              remoteUpdatedAt: existing.updatedAt,
            });
            continue;
          }
        }

        // Update existing (ownership verified above)
        await prisma.secret.update({
          where: { id: secret.id },
          data: {
            encryptedValue: secret.encryptedValue,
            encryptedValueIV: secret.encryptedValueIV,
          },
        });
        updated++;
      } else {
        // Check if key already exists
        const existing = await prisma.secret.findUnique({
          where: {
            projectId_environmentId_key: {
              projectId,
              environmentId,
              key: secret.key,
            },
          },
        });

        if (existing) {
          // Update by key
          await prisma.secret.update({
            where: { id: existing.id },
            data: {
              encryptedValue: secret.encryptedValue,
              encryptedValueIV: secret.encryptedValueIV,
            },
          });
          updated++;
        } else {
          // Create new - generate ID
          const { createId } = await import("@paralleldrive/cuid2");
          await prisma.secret.create({
            data: {
              id: createId(),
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
