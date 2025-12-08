/**
 * CLI Projects Endpoint
 * GET - List projects accessible to the user/token
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { authenticateToken, isTokenAuthError, isTokenAuthSuccess } from "@/lib/auth/token-auth";
import { checkTokenScope } from "@/lib/auth/token-permissions";
import type { ApiToken } from "@/lib/generated/prisma";

/**
 * GET /api/cli/projects - List accessible projects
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

  try {
    const { searchParams } = new URL(request.url);
    const organizationId = searchParams.get("organizationId");

    // Get user's organizations
    const orgMemberships = await prisma.organizationMember.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(organizationId ? { organizationId } : {}),
      },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    // Get projects for each org
    const projectsWithEnvs = [];

    for (const membership of orgMemberships) {
      const projects = await prisma.project.findMany({
        where: {
          organizationId: membership.organizationId,
          isArchived: false,
        },
        include: {
          environments: {
            select: {
              id: true,
              name: true,
              color: true,
            },
            orderBy: { createdAt: "asc" },
          },
        },
        orderBy: { name: "asc" },
      });

      // Filter by token scope if using token auth
      for (const project of projects) {
        if (apiToken) {
          const hasAccess = await checkTokenScope(apiToken, "project", project.id);
          if (!hasAccess) continue;
        }

        projectsWithEnvs.push({
          id: project.id,
          name: project.name,
          organizationId: membership.organizationId,
          organizationName: membership.organization.name,
          environments: project.environments,
        });
      }
    }

    return NextResponse.json({ projects: projectsWithEnvs });

  } catch (error) {
    console.error("Get CLI projects error:", error);
    return NextResponse.json({ error: "Failed to get projects" }, { status: 500 });
  }
}
