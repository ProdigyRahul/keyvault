import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { assertEnvironmentReadPermission } from "@/lib/rbac";

/**
 * GET /api/environments/[envId]/audit-logs
 * Get audit logs scoped to a specific environment
 *
 * Includes: environment.*, secret.* events for this environment
 * Requires: Environment read access (checked via assertEnvironmentReadPermission)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ envId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { envId } = await params;
  const { searchParams } = new URL(request.url);
  const cursor = searchParams.get("cursor");
  const rawLimit = parseInt(searchParams.get("limit") || "20", 10);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;

  try {
    // Check environment exists and get project/organization context
    const environment = await prisma.environment.findUnique({
      where: { id: envId },
      select: {
        id: true,
        name: true,
        projectId: true,
        project: {
          select: {
            id: true,
            organizationId: true,
          },
        },
      },
    });

    if (!environment) {
      return NextResponse.json(
        { error: "Environment not found" },
        { status: 404 }
      );
    }

    // Check permissions: Must have environment read access
    // This will throw 403 if user doesn't have access
    await assertEnvironmentReadPermission(session.user.id, envId);

    // Fetch audit logs for this environment
    // Filter: environment.*, secret.* events where metadata.environmentId matches
    const where = {
      organizationId: environment.project.organizationId,
      OR: [
        // Environment events
        {
          action: { startsWith: "environment." },
          entityType: "environment",
          entityId: envId,
        },
        // Secret events for this environment's secrets
        {
          action: { startsWith: "secret" },
          metadata: {
            path: ["environmentId"],
            equals: envId,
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
      environmentId: envId,
      environmentName: environment.name,
    });
  } catch (error: unknown) {
    // Handle permission errors (403) from assertion helpers
    if (error instanceof Error && "status" in error && (error as { status: number }).status === 403) {
      return NextResponse.json(
        { error: error.message || "Forbidden" },
        { status: 403 }
      );
    }

    console.error("Get environment audit logs error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
