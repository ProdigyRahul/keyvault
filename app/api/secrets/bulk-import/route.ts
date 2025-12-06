import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { z } from "zod";
import {
  canWriteToProject,
  assertEnvironmentWritePermission,
} from "@/lib/rbac";
import {
  createAuditLog,
  extractRequestMetadata,
  AUDIT_ACTIONS,
} from "@/lib/audit";
import { getUserUsageStats } from "@/lib/billing/limits";
import { checkRateLimit } from "@/lib/rate-limit";

const bulkImportSchema = z.object({
  projectId: z.string().min(20).max(32).regex(/^[a-z0-9]+$/),
  environmentId: z.string().min(20).max(32).regex(/^[a-z0-9]+$/),
  secrets: z
    .array(
      z.object({
        id: z.string().min(20).max(32).regex(/^[a-z0-9]+$/), // Client-generated CUID2 (used in AAD)
        key: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,49}$/),
        encryptedValue: z.string(),
        encryptedValueIV: z.string(),
      })
    )
    .min(1),
});

/**
 * POST /api/secrets/bulk-import
 * Bulk import secrets from .env file
 *
 * Note: Client must generate IDs for AAD binding BEFORE encryption
 */
export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Rate limit: 20 bulk imports per hour per user (heavy operation)
  const rateLimitKey = `bulk-import:${session.user.id}`;
  if (!(await checkRateLimit(rateLimitKey, 20, 3600))) {
    return NextResponse.json(
      { error: "Too many bulk import requests. Please try again later." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const validation = bulkImportSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const data = validation.data;

    // Step 1: Check project-level write access
    const canWrite = await canWriteToProject(session.user.id, data.projectId);

    if (!canWrite) {
      return NextResponse.json(
        { error: "Access denied: No write access to project" },
        { status: 403 }
      );
    }

    // Step 2: Check environment-level write access (throws 403 if denied)
    await assertEnvironmentWritePermission(
      session.user.id,
      data.environmentId
    );

    // Fetch project for organizationId (needed for audit log and other operations)
    const project = await prisma.project.findUnique({
      where: { id: data.projectId },
      select: {
        id: true,
        name: true,
        organizationId: true,
      },
    });

    if (!project) {
      return NextResponse.json(
        { error: "Project not found" },
        { status: 404 }
      );
    }

    // Validate environment belongs to this project
    const environment = await prisma.environment.findFirst({
      where: {
        id: data.environmentId,
        projectId: data.projectId,
      },
      select: {
        id: true,
        name: true,
      },
    });

    if (!environment) {
      return NextResponse.json(
        { error: "Environment not found for this project" },
        { status: 400 }
      );
    }

    // Fetch usage stats for limit check (will be used after de-duplication)
    const usageStats = await getUserUsageStats(session.user.id);

    // Check for duplicates (both in DB and within request payload)
    const existingSecrets = await prisma.secret.findMany({
      where: {
        projectId: data.projectId,
        environmentId: data.environmentId,
        key: {
          in: data.secrets.map((s) => s.key),
        },
      },
      select: { key: true },
    });

    const existingKeys = new Set(existingSecrets.map((s) => s.key));
    const seenKeys = new Set<string>();
    const duplicatesInPayload: string[] = [];

    const newSecrets = data.secrets.filter((s) => {
      // Check for duplicates within the same request
      if (seenKeys.has(s.key)) {
        duplicatesInPayload.push(s.key);
        return false; // Drop duplicates in payload
      }
      seenKeys.add(s.key);
      
      // Check against existing DB secrets
      return !existingKeys.has(s.key);
    });

    if (newSecrets.length === 0) {
      return NextResponse.json(
        { error: "All secrets already exist" },
        { status: 409 }
      );
    }

    // Check secret limit based on plan (after de-duplication for accurate count)
    if (usageStats) {
      const currentSecrets = usageStats.usage.secrets.current;
      const maxSecrets = usageStats.limits.maxSecrets;

      if (maxSecrets !== Infinity) {
        const remainingSlots = maxSecrets - currentSecrets;
        if (remainingSlots <= 0) {
          return NextResponse.json(
            {
              error: "Secret limit reached",
              message: `Your ${usageStats.plan} plan allows up to ${maxSecrets} secrets. Upgrade to import more.`,
              upgradeRequired: true,
              currentCount: currentSecrets,
              maxAllowed: maxSecrets,
            },
            { status: 403 }
          );
        }
        // Check actual new secrets count (after filtering duplicates)
        if (newSecrets.length > remainingSlots) {
          return NextResponse.json(
            {
              error: "Import exceeds secret limit",
              message: `You can only import ${remainingSlots} more secret(s). Your ${usageStats.plan} plan allows ${maxSecrets} total.`,
              upgradeRequired: true,
              currentCount: currentSecrets,
              maxAllowed: maxSecrets,
              remainingSlots,
              requestedCount: newSecrets.length,
            },
            { status: 403 }
          );
        }
      }
    }

    // Bulk create with client-provided IDs
    const result = await prisma.secret.createMany({
      data: newSecrets.map((secret) => ({
        id: secret.id, // Use client-generated ID (matches AAD binding)
        key: secret.key,
        encryptedValue: secret.encryptedValue,
        encryptedValueIV: secret.encryptedValueIV,
        projectId: data.projectId,
        environmentId: data.environmentId,
        createdById: session.user.id,
      })),
      skipDuplicates: true, // Handle race conditions gracefully (PostgreSQL ON CONFLICT DO NOTHING)
    });

    const skippedKeys = Array.from(existingKeys);

    // Audit log: Secrets bulk imported
    await createAuditLog({
      organizationId: project.organizationId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.SECRETS_BULK_IMPORTED,
      entityType: "secret",
      entityId: null, // Multiple secrets, no single ID
      metadata: {
        projectId: project.id,
        projectName: project.name,
        environmentId: environment.id,
        environmentName: environment.name,
        importedCount: result.count,
        skippedCount: data.secrets.length - result.count,
        skippedKeys: skippedKeys.slice(0, 10), // First 10 skipped keys only
        duplicatesInRequestCount: duplicatesInPayload.length,
        importSource: "env_file",
      },
      ...extractRequestMetadata(request),
    });

    return NextResponse.json({
      success: true,
      imported: result.count,
      skipped: data.secrets.length - result.count,
      skippedKeys,
      duplicatesInRequest: duplicatesInPayload.length,
    });
  } catch (error: unknown) {
    // Handle permission errors (403) from assertion helpers
    if (error instanceof Error && "status" in error && (error as { status: number }).status === 403) {
      const httpError = error as { message: string; status: number; reason?: string };
      return NextResponse.json(
        { error: httpError.message, reason: httpError.reason },
        { status: 403 }
      );
    }

    console.error("Bulk import error:", error);
    return NextResponse.json(
      { error: "Failed to import secrets" },
      { status: 500 }
    );
  }
}
