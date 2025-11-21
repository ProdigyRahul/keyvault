import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { getSecretPermissions } from "@/lib/rbac";
import {
  createAuditLog,
  extractRequestMetadata,
  shouldAuditSecretReads,
  AUDIT_ACTIONS,
} from "@/lib/audit";

interface RouteContext {
  params: Promise<{
    secretId: string;
  }>;
}

/**
 * GET /api/secrets/[secretId]
 * Get secret with encrypted value (for client-side decryption)
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { secretId } = await context.params;

    // Check permissions using RBAC (checks org → project → environment hierarchy)
    const permissions = await getSecretPermissions(session.user.id, secretId);

    if (!permissions.canRead) {
      return NextResponse.json(
        {
          error: permissions.reason || "Access denied",
        },
        { status: 403 }
      );
    }

    const secret = await prisma.secret.findUnique({
      where: { id: secretId },
      select: {
        id: true,
        key: true,
        encryptedValue: true,
        encryptedValueIV: true,
        projectId: true,
        environmentId: true,
        project: {
          select: {
            organizationId: true,
            name: true,
          },
        },
        environment: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!secret) {
      return NextResponse.json({ error: "Secret not found" }, { status: 404 });
    }

    // Update lastAccessedAt timestamp (lightweight tracking)
    await prisma.secret.update({
      where: { id: secretId },
      data: { lastAccessedAt: new Date() },
    });

    // Optional: Audit secret reads if enabled for this organization
    const shouldAudit = await shouldAuditSecretReads(
      secret.project.organizationId
    );
    if (shouldAudit) {
      await createAuditLog({
        organizationId: secret.project.organizationId,
        userId: session.user.id,
        action: AUDIT_ACTIONS.SECRET_ACCESSED,
        entityType: "secret",
        entityId: secret.id,
        metadata: {
          key: secret.key,
          projectId: secret.projectId,
          projectName: secret.project.name,
          environmentId: secret.environmentId,
          environmentName: secret.environment.name,
        },
        ...extractRequestMetadata(request),
      });
    }

    return NextResponse.json({
      id: secret.id,
      key: secret.key,
      encryptedValue: secret.encryptedValue,
      encryptedValueIV: secret.encryptedValueIV,
      metadata: {
        orgId: secret.project.organizationId,
        projectId: secret.projectId,
        envId: secret.environmentId,
        secretId: secret.id,
      },
    });
  } catch (error) {
    console.error("Get secret error:", error);
    return NextResponse.json(
      { error: "Failed to fetch secret" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/secrets/[secretId]
 * Update secret value
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { secretId } = await context.params;
    const body = await request.json();
    const { encryptedValue, encryptedValueIV } = body;

    if (!encryptedValue || !encryptedValueIV) {
      return NextResponse.json(
        { error: "Missing encrypted value" },
        { status: 400 }
      );
    }

    // Check write permissions using RBAC
    const permissions = await getSecretPermissions(session.user.id, secretId);

    if (!permissions.canWrite) {
      return NextResponse.json(
        {
          error: permissions.reason || "Access denied: No write access",
        },
        { status: 403 }
      );
    }

    // Fetch secret details for audit logging
    const secret = await prisma.secret.findUnique({
      where: { id: secretId },
      select: {
        id: true,
        key: true,
        projectId: true,
        environmentId: true,
        project: {
          select: {
            organizationId: true,
            name: true,
          },
        },
        environment: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!secret) {
      return NextResponse.json({ error: "Secret not found" }, { status: 404 });
    }

    // Atomic operation: Authorization + update in single query (prevents TOCTOU)
    const result = await prisma.secret.updateMany({
      where: {
        id: secretId,
        project: {
          organization: {
            members: {
              some: { userId: session.user.id },
            },
          },
        },
      },
      data: {
        encryptedValue,
        encryptedValueIV,
        updatedAt: new Date(),
      },
    });

    // If count is 0, secret doesn't exist OR user lacks access
    if (result.count === 0) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Audit log: Secret updated
    await createAuditLog({
      organizationId: secret.project.organizationId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.SECRET_UPDATED,
      entityType: "secret",
      entityId: secret.id,
      metadata: {
        key: secret.key,
        projectId: secret.projectId,
        projectName: secret.project.name,
        environmentId: secret.environmentId,
        environmentName: secret.environment.name,
        changeType: "value_updated",
      },
      ...extractRequestMetadata(request),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update secret error:", error);
    return NextResponse.json(
      { error: "Failed to update secret" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/secrets/[secretId]
 * Delete secret permanently
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { secretId } = await context.params;

    // Check write permissions using RBAC
    const permissions = await getSecretPermissions(session.user.id, secretId);

    if (!permissions.canWrite) {
      return NextResponse.json(
        {
          error: permissions.reason || "Access denied: No write access",
        },
        { status: 403 }
      );
    }

    // Fetch secret details for audit logging (before deletion)
    const secret = await prisma.secret.findUnique({
      where: { id: secretId },
      select: {
        id: true,
        key: true,
        projectId: true,
        environmentId: true,
        project: {
          select: {
            organizationId: true,
            name: true,
          },
        },
        environment: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!secret) {
      return NextResponse.json({ error: "Secret not found" }, { status: 404 });
    }

    // Delete the secret
    await prisma.secret.delete({
      where: { id: secretId },
    });

    // Audit log: Secret deleted
    await createAuditLog({
      organizationId: secret.project.organizationId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.SECRET_DELETED,
      entityType: "secret",
      entityId: secret.id,
      metadata: {
        key: secret.key,
        projectId: secret.projectId,
        projectName: secret.project.name,
        environmentId: secret.environmentId,
        environmentName: secret.environment.name,
      },
      ...extractRequestMetadata(request),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete secret error:", error);
    return NextResponse.json(
      { error: "Failed to delete secret" },
      { status: 500 }
    );
  }
}
