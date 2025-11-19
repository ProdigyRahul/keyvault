import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";

/**
 * GET /api/invites/by-code/[code]
 * Lookup invitation by 6-digit code (SECURE)
 * 
 * SECURITY:
 * - MUST require authentication (prevent brute-force)
 * - Rate limited per-IP AND per-user
 * - Only returns token if code matches user's email
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  // ✅ SECURITY: Require authentication (prevent brute-force attacks)
  if (!session?.user) {
    return NextResponse.json(
      {
        error: "Unauthorized: Please sign in to verify invitation code",
        redirectTo: "/sign-in",
      },
      { status: 401 }
    );
  }

  const { code } = await params;

  // Validate code format (6 digits)
  if (!/^\d{6}$/.test(code)) {
    return NextResponse.json(
      { error: "Invalid code format. Code must be 6 digits." },
      { status: 400 }
    );
  }

  try {
    // ✅ SECURITY: Dual rate limiting (per-IP AND per-user to prevent brute-force)
    const ipAddress =
      request.headers.get("x-forwarded-for") ||
      request.headers.get("x-real-ip") ||
      "unknown";
    const ipKey = `code-lookup:ip:${ipAddress}`;
    const userKey = `code-lookup:user:${session.user.id}`;

    // 10 attempts per hour per IP
    if (!(await checkRateLimit(ipKey, 10, 3600))) {
      return NextResponse.json(
        {
          error: "Too many code verification attempts. Please try again later.",
        },
        { status: 429 }
      );
    }

    // 5 attempts per hour per user
    if (!(await checkRateLimit(userKey, 5, 3600))) {
      return NextResponse.json(
        {
          error: "Too many code verification attempts. Please try again later.",
        },
        { status: 429 }
      );
    }

    // ✅ SECURITY: Find invitation matching code AND invitee email
    // This prevents unauthorized users from looking up codes
    const invitation = await prisma.invitation.findFirst({
      where: {
        code,
        status: "PENDING",
        expiresAt: { gt: new Date() },
        inviteeEmail: session.user.email.toLowerCase(), // Must match logged-in user's email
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

    if (!invitation) {
      // Generic error (don't reveal if code exists or not)
      return NextResponse.json(
        { error: "Invalid or expired invitation code" },
        { status: 404 }
      );
    }

    // Return token only (redirect client to /verify-invite/[token])
    return NextResponse.json({
      success: true,
      token: invitation.token,
      organizationName: invitation.organization.name,
      role: invitation.role,
      message: "Invitation code verified successfully",
    });
  } catch (error) {
    console.error("Code lookup error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
