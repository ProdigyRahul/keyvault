import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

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

    const secret = await prisma.secret.findFirst({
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
          },
        },
      },
    });

    if (!secret) {
      return NextResponse.json(
        { error: "Secret not found or access denied" },
        { status: 404 }
      );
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

    // Atomic operation: Authorization + deletion in single query (prevents TOCTOU)
    const result = await prisma.secret.deleteMany({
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
    });

    // If count is 0, secret doesn't exist OR user lacks access
    if (result.count === 0) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete secret error:", error);
    return NextResponse.json(
      { error: "Failed to delete secret" },
      { status: 500 }
    );
  }
}
