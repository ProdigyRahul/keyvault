import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

/**
 * GET /api/organizations/[orgId]/audit-logs
 * Get audit logs for an organization
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ orgId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { orgId } = await params;
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");
  const cursor = searchParams.get("cursor");
  const rawLimit = parseInt(searchParams.get("limit") || "20", 10);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;

  try {
    // Check membership - audit logs restricted to OWNER/ADMIN only
    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: orgId,
          userId: session.user.id,
        },
        deletedAt: null,
      },
      select: {
        role: true,
      },
    });

    if (!membership) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Restrict audit log access to OWNER and ADMIN only (security best practice)
    if (!["OWNER", "ADMIN"].includes(membership.role)) {
      return NextResponse.json(
        { error: "Forbidden: Only OWNER or ADMIN can view audit logs" },
        { status: 403 }
      );
    }

    // Build where clause
    const where: { organizationId: string; action?: string } = { organizationId: orgId };
    if (action && action !== "all") {
      where.action = action;
    }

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
    });
  } catch (error) {
    console.error("Get audit logs error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
