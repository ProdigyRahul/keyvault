import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

/**
 * GET /api/invites?me=1
 * Get pending invitations for the current user (for header indicator)
 */
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const me = searchParams.get("me");

    if (me === "1") {
      // Get invitations for current user's email
      const invitations = await prisma.invitation.findMany({
        where: {
          inviteeEmail: session.user.email.toLowerCase(),
          status: "PENDING",
          expiresAt: { gt: new Date() },
        },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
            },
          },
          invitedBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      return NextResponse.json({ invitations });
    }

    // Default: return empty array
    return NextResponse.json({ invitations: [] });
  } catch (error) {
    console.error("Get invitations error:", error);
    return NextResponse.json(
      { error: "Failed to fetch invitations" },
      { status: 500 }
    );
  }
}
