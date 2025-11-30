import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { canAccessProject } from "@/lib/rbac";
import { checkMemberLimitBlock } from "@/lib/billing/limits";

/**
 * GET /api/projects/[projectId]/vault-key
 * Fetch current user's UserProjectKey (wrapped project vault key)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await params;

  try {
    // Check user has access to this project
    const hasAccess = await canAccessProject(session.user.id, projectId);

    if (!hasAccess) {
      return NextResponse.json(
        { error: "Access denied to this project" },
        { status: 403 }
      );
    }

    // Check member limit block before returning vault key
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

    // Try UserProjectKey first (for shared members)
    const userProjectKey = await prisma.userProjectKey.findFirst({
      where: {
        userId: session.user.id,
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
      // Shared member flow: user-wrapped key (wrapped with personal vault key)
      return NextResponse.json({
        hasKey: true,
        keyType: "user",
        wrappedProjectKey: userProjectKey.wrappedProjectKey,
        wrappedKeyIV: userProjectKey.wrappedKeyIV,
        kdfSalt: userProjectKey.kdfSalt,
      });
    }

    // Fallback: Check if user is creator/member - fetch org-wrapped key from Project
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        wrappedProjectVaultKey: true,
        wrappedProjectVaultKeyIV: true,
        organizationId: true,
      },
    });

    if (project) {
      // Creator/owner flow: project key wrapped with creator's personal vault key (NEW)
      // or organization vault key (LEGACY - before Nov 19, 2025)
      //
      // Note: "org" keyType indicates this is the project's primary key (vs. user-shared)
      // The unwrapping hook tries personal vault key first, then falls back to org vault key
      // for backward compatibility with projects created before the architecture change
      return NextResponse.json({
        hasKey: true,
        keyType: "org",
        wrappedProjectKey: project.wrappedProjectVaultKey,
        wrappedKeyIV: project.wrappedProjectVaultKeyIV,
        organizationId: project.organizationId, // Required for legacy fallback
      });
    }

    // No key available at all
    return NextResponse.json({
      hasKey: false,
      message: "No project key available",
    });
  } catch (error) {
    console.error("Get project vault key error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
