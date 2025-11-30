import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { z } from "zod";
import {
  canAccessProject,
  canWriteToProject,
  assertEnvironmentReadPermission,
  assertEnvironmentWritePermission,
} from "@/lib/rbac";
import {
  createAuditLog,
  extractRequestMetadata,
  AUDIT_ACTIONS,
} from "@/lib/audit";
import { canCreateSecret, checkMemberLimitBlock } from "@/lib/billing/limits";

const createSecretSchema = z.object({
  id: z.string().min(20).max(32).regex(/^[a-z0-9]+$/), // Client-generated CUID2 for AAD binding
  projectId: z.string().min(20).max(32).regex(/^[a-z0-9]+$/),
  environmentId: z.string().min(20).max(32).regex(/^[a-z0-9]+$/),
  key: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,49}$/, "Invalid key format"),
  encryptedValue: z.string(),
  encryptedValueIV: z.string(),
});

/**
 * GET /api/secrets?projectId=xxx&environmentId=yyy
 * List secrets for a project (with optional environment filter)
 */
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId");
    const environmentId = searchParams.get("environmentId");
    const keysOnly = searchParams.get("keysOnly") === "true";

    if (!projectId) {
      return NextResponse.json(
        { error: "projectId is required" },
        { status: 400 }
      );
    }

    // Require environmentId for security (prevent listing all secrets across environments)
    if (!environmentId) {
      return NextResponse.json(
        {
          error: "environmentId is required",
          hint: "Specify which environment's secrets you want to access",
        },
        { status: 400 }
      );
    }

    // Check user has access to project (enforces project-level RBAC)
    const hasAccess = await canAccessProject(session.user.id, projectId);

    if (!hasAccess) {
      return NextResponse.json(
        { error: "Access denied: No project access" },
        { status: 403 }
      );
    }

    // Check user has read access to environment (throws 403 if denied)
    await assertEnvironmentReadPermission(session.user.id, environmentId);

    // Check member limit block before fetching secrets
    const projectForLimit = await prisma.project.findUnique({
      where: { id: projectId },
      select: { organizationId: true },
    });

    if (projectForLimit) {
      const memberBlock = await checkMemberLimitBlock(
        session.user.id,
        projectForLimit.organizationId
      );
      if (memberBlock.blocked) {
        return NextResponse.json(
          {
            error: "Access restricted",
            reason: "organization_over_member_limit",
            message: `Organization has ${memberBlock.status?.currentCount} members but the owner's plan allows ${memberBlock.status?.maxAllowed}. Contact the organization owner to upgrade.`,
            upgradeRequired: true,
          },
          { status: 403 }
        );
      }
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        wrappedProjectVaultKey: true,
        wrappedProjectVaultKeyIV: true,
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Lightweight response for conflict detection
    if (keysOnly) {
      const secrets = await prisma.secret.findMany({
        where: {
          projectId,
          ...(environmentId ? { environmentId } : {}),
        },
        select: {
          key: true,
        },
      });

      return NextResponse.json({
        keys: secrets.map((s) => s.key),
      });
    }

    const secrets = await prisma.secret.findMany({
      where: {
        projectId,
        ...(environmentId ? { environmentId } : {}),
      },
      select: {
        id: true,
        key: true,
        encryptedValue: true, // Include for client-side decryption
        encryptedValueIV: true, // Include for client-side decryption
        projectId: true,
        environmentId: true,
        createdAt: true,
        updatedAt: true,
        lastAccessedAt: true,
        environment: {
          select: {
            id: true,
            name: true,
            color: true,
          },
        },
        createdBy: {
          select: {
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return NextResponse.json({
      secrets,
      project: {
        id: project.id,
        wrappedProjectVaultKey: project.wrappedProjectVaultKey,
        wrappedProjectVaultKeyIV: project.wrappedProjectVaultKeyIV,
      },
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

    console.error("Get secrets error:", error);
    return NextResponse.json(
      { error: "Failed to fetch secrets" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/secrets
 * Create a new secret
 */
export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const validation = createSecretSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const data = validation.data;

    // Check user has write access to project (enforces project-level RBAC)
    const canWrite = await canWriteToProject(session.user.id, data.projectId);

    if (!canWrite) {
      return NextResponse.json(
        { error: "Access denied: No write access to project" },
        { status: 403 }
      );
    }

    // Check user has write access to environment (throws 403 if denied)
    await assertEnvironmentWritePermission(session.user.id, data.environmentId);

    const project = await prisma.project.findUnique({
      where: { id: data.projectId },
      select: {
        id: true,
        name: true,
        organizationId: true,
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Check member limit block before creating secret
    const memberBlock = await checkMemberLimitBlock(
      session.user.id,
      project.organizationId
    );
    if (memberBlock.blocked) {
      return NextResponse.json(
        {
          error: "Access restricted",
          reason: "organization_over_member_limit",
          message: `Organization has ${memberBlock.status?.currentCount} members but the owner's plan allows ${memberBlock.status?.maxAllowed}. Contact the organization owner to upgrade.`,
          upgradeRequired: true,
        },
        { status: 403 }
      );
    }

    // Check secret limit based on plan
    const limitCheck = await canCreateSecret(session.user.id);
    if (!limitCheck.allowed) {
      return NextResponse.json(
        {
          error: "Secret limit reached",
          message: limitCheck.reason,
          upgradeRequired: limitCheck.upgradeRequired,
          currentCount: limitCheck.currentCount,
          maxAllowed: limitCheck.maxAllowed,
        },
        { status: 403 }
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

    // Check for duplicate key in same project+environment
    const existingSecret = await prisma.secret.findUnique({
      where: {
        projectId_environmentId_key: {
          projectId: data.projectId,
          environmentId: data.environmentId,
          key: data.key,
        },
      },
    });

    if (existingSecret) {
      return NextResponse.json(
        { error: `Secret ${data.key} already exists in this environment` },
        { status: 409 }
      );
    }

    // Create secret
    try {
      const secret = await prisma.secret.create({
        data: {
          id: data.id, // Use client-generated ID (matches AAD binding)
          key: data.key,
          encryptedValue: data.encryptedValue,
          encryptedValueIV: data.encryptedValueIV,
          projectId: data.projectId,
          environmentId: data.environmentId,
          createdById: session.user.id,
        },
      });

      // Audit log: Secret created
      await createAuditLog({
        organizationId: project.organizationId,
        userId: session.user.id,
        action: AUDIT_ACTIONS.SECRET_CREATED,
        entityType: "secret",
        entityId: secret.id,
        metadata: {
          key: secret.key,
          projectId: project.id,
          projectName: project.name,
          environmentId: environment.id,
          environmentName: environment.name,
        },
        ...extractRequestMetadata(request),
      });

      return NextResponse.json({
        success: true,
        secret: {
          id: secret.id,
          key: secret.key,
          environmentId: secret.environmentId,
        },
      });
    } catch (createError: unknown) {
      // Handle unique constraint violation (race condition)
      if (createError && typeof createError === "object" && "code" in createError && createError.code === "P2002") {
        return NextResponse.json(
          { error: `Secret ${data.key} already exists in this environment` },
          { status: 409 }
        );
      }
      // Re-throw other errors to outer catch
      throw createError;
    }
  } catch (error: unknown) {
    // Handle permission errors (403) from assertion helpers
    if (error instanceof Error && "status" in error && (error as { status: number }).status === 403) {
      const httpError = error as { message: string; status: number; reason?: string };
      return NextResponse.json(
        { error: httpError.message, reason: httpError.reason },
        { status: 403 }
      );
    }

    console.error("Create secret error:", error);
    return NextResponse.json(
      { error: "Failed to create secret" },
      { status: 500 }
    );
  }
}
