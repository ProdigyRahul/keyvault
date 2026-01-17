import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { z } from "zod";
import { canAccessProject } from "@/lib/rbac";
import {
  createAuditLog,
  extractRequestMetadata,
  AUDIT_ACTIONS,
} from "@/lib/audit";

const exportAuditSchema = z.object({
  projectId: z.string().min(20).max(32),
  environmentId: z.string().min(20).max(32),
  environmentName: z.string(),
  secretCount: z.number().int().min(0),
});

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const validation = exportAuditSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed" },
        { status: 400 }
      );
    }

    const data = validation.data;

    const hasAccess = await canAccessProject(session.user.id, data.projectId);
    if (!hasAccess) {
      return NextResponse.json(
        { error: "Access denied" },
        { status: 403 }
      );
    }

    const project = await prisma.project.findUnique({
      where: { id: data.projectId },
      select: {
        id: true,
        name: true,
        organizationId: true,
      },
    });

    if (!project) {
      return NextResponse.json(
        { error: "Project not found" },
        { status: 404 }
      );
    }

    await createAuditLog({
      organizationId: project.organizationId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.SECRETS_EXPORTED,
      entityType: "environment",
      entityId: data.environmentId,
      metadata: {
        projectId: project.id,
        projectName: project.name,
        environmentId: data.environmentId,
        environmentName: data.environmentName,
        secretCount: data.secretCount,
        format: "txt",
      },
      ...extractRequestMetadata(request),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Export audit log error:", error);
    return NextResponse.json(
      { error: "Failed to log export" },
      { status: 500 }
    );
  }
}
