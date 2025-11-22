import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { canManageProject } from "@/lib/rbac";

/**
 * GET /api/projects/[projectId]/audit-logs
 * Get audit logs scoped to a specific project
 *
 * Includes: project.*, environment.*, secret.* events for this project
 * Requires: Project ADMIN or Organization OWNER/ADMIN
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await params;
  const { searchParams } = new URL(request.url);
  const cursor = searchParams.get("cursor");
  const rawLimit = parseInt(searchParams.get("limit") || "20", 10);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;

  try {
    // Check project exists and get organization ID
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        organizationId: true,
      },
    });

    if (!project) {
      return NextResponse.json(
        { error: "Project not found" },
        { status: 404 }
      );
    }

    // Check permissions: Must be project ADMIN or org OWNER/ADMIN
    const canManage = await canManageProject(session.user.id, projectId);

    if (!canManage) {
      return NextResponse.json(
        { error: "Forbidden: Only project ADMIN or organization OWNER/ADMIN can view project audit logs" },
        { status: 403 }
      );
    }

    // Fetch audit logs for this project
    // Filter: project.*, environment.*, secret.* events where metadata.projectId matches
    const where = {
      organizationId: project.organizationId,
      OR: [
        // Project events
        {
          action: { startsWith: "project." },
          entityType: "project",
          entityId: projectId,
        },
        // Environment events for this project's environments
        {
          action: { startsWith: "environment." },
          metadata: {
            path: ["projectId"],
            equals: projectId,
          },
        },
        // Secret events for this project's secrets
        {
          action: { startsWith: "secret" },
          metadata: {
            path: ["projectId"],
            equals: projectId,
          },
        },
      ],
    };

    // Get total count for this filter
    const total = await prisma.auditLog.count({ where });

    // Fetch audit logs with cursor-based pagination
    // Fetch limit + 1 to check if there are more results
    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });

    // Check if there are more results
    const hasMore = logs.length > limit;
    const paginatedLogs = hasMore ? logs.slice(0, limit) : logs;
    const nextCursor = hasMore ? paginatedLogs[paginatedLogs.length - 1]?.id : null;

    // Fetch user details for each log (batch query)
    const userIds = [
      ...new Set(paginatedLogs.map((log) => log.userId).filter(Boolean) as string[]),
    ];

    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
      },
    });

    const userMap = new Map(users.map((u) => [u.id, u]));

    // Combine logs with user data
    const logsWithUsers = paginatedLogs.map((log) => ({
      ...log,
      user: log.userId ? userMap.get(log.userId) || null : null,
    }));

    return NextResponse.json({
      logs: logsWithUsers,
      total,
      nextCursor,
      hasMore,
      projectId,
    });
  } catch (error) {
    console.error("Get project audit logs error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
