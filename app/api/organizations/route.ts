import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { z } from "zod";
import {
  createAuditLog,
  extractRequestMetadata,
  AUDIT_ACTIONS,
} from "@/lib/audit";
import { canCreateOrganization } from "@/lib/billing/limits";

const createOrgSchema = z.object({
  name: z.string().min(3).max(50),
  wrappedOrgVaultKey: z.string(),
  wrappedOrgVaultKeyIV: z.string(),
  kdfSalt: z.string(),
});

/**
 * GET /api/organizations
 * List all organizations user is a member of
 */
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const organizations = await prisma.organization.findMany({
      where: {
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
        members: {
          where: { userId: session.user.id, deletedAt: null },
          select: { role: true },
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
      orderBy: {
        createdAt: "asc", // First org created is the default one
      },
    });

    // SECURITY FIX: Calculate project count based on user's RBAC permissions
    // OWNER/ADMIN see all projects, MEMBER/VIEWER see only accessible projects
    const orgsWithCounts = await Promise.all(
      organizations.map(async (org) => {
        const userRole = org.members[0]?.role;
        let projectCount: number;

        if (userRole === "OWNER" || userRole === "ADMIN") {
          // Org owners/admins can see all projects
          projectCount = await prisma.project.count({
            where: { organizationId: org.id, isArchived: false },
          });
        } else {
          // Members/Viewers can only see:
          // 1. Projects they're explicitly added to (ProjectMember record)
          const explicitAccessCount = await prisma.projectMember.count({
            where: {
              userId: session.user.id,
              project: { organizationId: org.id, isArchived: false },
            },
          });

          // 2. Unrestricted projects (projects with no ProjectMember records)
          const unrestrictedProjectCount = await prisma.project.count({
            where: {
              organizationId: org.id,
              isArchived: false,
              projectMembers: { none: {} },
            },
          });

          projectCount = explicitAccessCount + unrestrictedProjectCount;
        }

        return {
          id: org.id,
          name: org.name,
          ownerId: org.ownerId,
          role: userRole,
          projectCount,
          memberCount: org._count.members,
          createdAt: org.createdAt,
        };
      })
    );

    return NextResponse.json({
      organizations: orgsWithCounts,
    });
  } catch (error) {
    console.error("Get organizations error:", error);
    return NextResponse.json(
      { error: "Failed to fetch organizations" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/organizations
 * Create a new organization
 */
export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Check plan limits before creating organization
    const limitCheck = await canCreateOrganization(session.user.id);
    if (!limitCheck.allowed) {
      return NextResponse.json(
        {
          error: limitCheck.reason,
          upgradeRequired: limitCheck.upgradeRequired,
          currentCount: limitCheck.currentCount,
          maxAllowed: limitCheck.maxAllowed,
        },
        { status: 403 }
      );
    }

    const body = await request.json();
    const validation = createOrgSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const data = validation.data;

    // Create organization and user vault key in transaction
    const organization = await prisma.$transaction(async (tx) => {
      // Create organization
      const org = await tx.organization.create({
        data: {
          name: data.name,
          ownerId: session.user.id,
        },
      });

      // Create organization membership for owner
      await tx.organizationMember.create({
        data: {
          organizationId: org.id,
          userId: session.user.id,
          role: "OWNER",
        },
      });

      // Create user vault key entry (wrapped org vault key)
      await tx.userVaultKey.create({
        data: {
          userId: session.user.id,
          organizationId: org.id,
          wrappedVaultKey: data.wrappedOrgVaultKey,
          wrappedKeyIV: data.wrappedOrgVaultKeyIV,
          kdfSalt: data.kdfSalt,
          kdfAlgorithm: "PBKDF2-HMAC-SHA256",
          kdfIterations: 600000,
        },
      });

      return org;
    });

    // Audit log: Organization created
    await createAuditLog({
      organizationId: organization.id,
      userId: session.user.id,
      action: AUDIT_ACTIONS.ORGANIZATION_CREATED,
      entityType: "organization",
      entityId: organization.id,
      metadata: {
        organizationId: organization.id,
        organizationName: organization.name,
        ownerUserId: session.user.id,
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
    console.error("Create organization error:", error);
    return NextResponse.json(
      { error: "Failed to create organization" },
      { status: 500 }
    );
  }
}
