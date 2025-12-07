import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { z } from "zod";
import {
  createAuditLog,
  extractRequestMetadata,
  AUDIT_ACTIONS,
} from "@/lib/audit";

const orgUpdateSchema = z.object({
  name: z
    .string()
    .min(3, "Name must be at least 3 characters")
    .max(50, "Name must be at most 50 characters")
    .trim(),
  auditSecretReads: z.boolean().optional(),
});

interface RouteContext {
  params: Promise<{
    orgId: string;
  }>;
}

/**
 * GET /api/organizations/[orgId]
 * Get organization details including wrapped vault key
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { orgId } = await context.params;

    // Get organization with user's vault key
    const organization = await prisma.organization.findFirst({
      where: {
        id: orgId,
        members: {
          some: {
            userId: session.user.id,
            deletedAt: null,
          },
        },
      },
      select: {
        id: true,
        name: true,
        ownerId: true,
        createdAt: true,
        userVaultKeys: {
          where: { userId: session.user.id },
          select: {
            wrappedVaultKey: true,
            wrappedKeyIV: true,
            kdfSalt: true,
            kdfAlgorithm: true,
            kdfIterations: true,
          },
        },
        members: {
          where: { userId: session.user.id, deletedAt: null },
          select: { role: true },
        },
        projects: {
          where: { isArchived: false },
          select: { id: true },
        },
        _count: {
          select: {
            members: {
              where: {
                deletedAt: null,
              },
            },
          },
        },
      },
    });

    if (!organization) {
      return NextResponse.json(
        { error: "Organization not found or access denied" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      id: organization.id,
      name: organization.name,
      ownerId: organization.ownerId,
      role: organization.members[0]?.role,
      projectCount: organization.projects.length,
      memberCount: organization._count.members,
      createdAt: organization.createdAt,
      vaultKey: organization.userVaultKeys[0] || null,
    });
  } catch (error) {
    console.error("Get organization error:", error);
    return NextResponse.json(
      { error: "Failed to fetch organization" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/organizations/[orgId]
 * Update organization name
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { orgId } = await context.params;
    const body = await request.json();

    // Validate update data
    const validation = orgUpdateSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: validation.error.format(),
        },
        { status: 400 }
      );
    }

    // Check user is owner or admin
    const membership = await prisma.organizationMember.findFirst({
      where: {
        organizationId: orgId,
        userId: session.user.id,
        deletedAt: null,
        role: {
          in: ["OWNER", "ADMIN"],
        },
      },
    });

    if (!membership) {
      return NextResponse.json(
        { error: "Only owners and admins can update organization" },
        { status: 403 }
      );
    }

    // Fetch current organization name for audit log
    const currentOrg = await prisma.organization.findUnique({
      where: { id: orgId },
      select: { name: true },
    });

    if (!currentOrg) {
      return NextResponse.json(
        { error: "Organization not found" },
        { status: 404 }
      );
    }

    // Build update data object
    interface OrgUpdateData {
      name: string;
      auditSecretReads?: boolean;
    }

    const updateData: OrgUpdateData = {
      name: validation.data.name,
    };

    // Only include auditSecretReads if it's provided
    if (validation.data.auditSecretReads !== undefined) {
      updateData.auditSecretReads = validation.data.auditSecretReads;
    }

    // Use validated data
    const organization = await prisma.organization.update({
      where: { id: orgId },
      data: updateData,
    });

    // Audit log: Organization updated
    await createAuditLog({
      organizationId: orgId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.ORGANIZATION_UPDATED,
      entityType: "organization",
      entityId: orgId,
      metadata: {
        organizationId: orgId,
        oldName: currentOrg.name,
        newName: organization.name,
      },
      ...extractRequestMetadata(request),
    });

    return NextResponse.json({
      success: true,
      organization: {
        id: organization.id,
        name: organization.name,
      },
    });
  } catch (error) {
    console.error("Update organization error:", error);
    return NextResponse.json(
      { error: "Failed to update organization" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/organizations/[orgId]
 * Delete organization (owner only)
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { orgId } = await context.params;

    // Check user is owner and fetch details for audit log
    const organization = await prisma.organization.findFirst({
      where: {
        id: orgId,
        ownerId: session.user.id,
      },
      select: {
        id: true,
        name: true,
        _count: {
          select: {
            members: {
              where: { deletedAt: null },
            },
            projects: true,
          },
        },
      },
    });

    if (!organization) {
      return NextResponse.json(
        { error: "Only the owner can delete the organization" },
        { status: 403 }
      );
    }

    // Audit log: Organization deleted (must be created BEFORE deletion
    // because the audit log has a foreign key to the organization)
    await createAuditLog({
      organizationId: orgId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.ORGANIZATION_DELETED,
      entityType: "organization",
      entityId: orgId,
      metadata: {
        organizationId: orgId,
        organizationName: organization.name,
        memberCount: organization._count.members,
        projectCount: organization._count.projects,
        ownerUserId: session.user.id,
      },
      ...extractRequestMetadata(request),
    });

    // Delete organization (cascade will delete members, projects, secrets, audit logs, etc.)
    await prisma.organization.delete({
      where: { id: orgId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete organization error:", error);
    return NextResponse.json(
      { error: "Failed to delete organization" },
      { status: 500 }
    );
  }
}
