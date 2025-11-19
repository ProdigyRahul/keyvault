import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { createAuditLog } from "@/lib/audit";

/**
 * POST /api/invites/[token]/decline
 * Decline an invitation
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { token } = await params;

  try {
    const invitation = await prisma.invitation.findUnique({
      where: { token },
    });

    if (!invitation) {
      return NextResponse.json(
        { error: "Invitation not found" },
        { status: 404 }
      );
    }

    if (invitation.status !== "PENDING") {
      return NextResponse.json(
        { error: `Cannot decline ${invitation.status.toLowerCase()} invitation` },
        { status: 400 }
      );
    }

    // Email must match
    if (
      invitation.inviteeEmail.toLowerCase() !==
      session.user.email.toLowerCase()
    ) {
      return NextResponse.json(
        { error: "This invitation is not for you" },
        { status: 403 }
      );
    }

    // Update invitation status
    await prisma.invitation.update({
      where: { id: invitation.id },
      data: {
        status: "DECLINED",
        declinedAt: new Date(),
      },
    });

    // Audit log
    await createAuditLog({
      organizationId: invitation.organizationId,
      userId: null, // User declined before joining
      action: "member.invitation_declined",
      entityType: "invitation",
      entityId: invitation.id,
      metadata: {
        inviteeEmail: invitation.inviteeEmail,
      },
      ipAddress:
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "unknown",
      userAgent: request.headers.get("user-agent") || "unknown",
    });

    return NextResponse.json({
      success: true,
      message: "Invitation declined",
    });
  } catch (error) {
    console.error("Decline invitation error:", error);
    return NextResponse.json(
      { error: "Failed to decline invitation" },
      { status: 500 }
    );
  }
}
