import { after } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { sendEmail } from "@/lib/email";
import { getEmailTemplate } from "@/lib/email-templates";
import prisma from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const { email } = await request.json();

    // Validate email
    if (!email || typeof email !== "string") {
      return Response.json(
        { error: "Email is required" },
        { status: 400 }
      );
    }

    // Rate limit: 5 requests per hour per email to prevent enumeration attacks
    const rateLimitKey = `verify-email:${email.toLowerCase()}`;
    const rateLimitOk = await checkRateLimit(rateLimitKey, 5, 3600);
    if (!rateLimitOk) {
      return Response.json(
        { error: "Too many requests. Please try again later." },
        { status: 429 }
      );
    }

    // Find user
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      // Don't reveal whether user exists for security
      return Response.json({ success: true });
    }

    if (user.emailVerified) {
      return Response.json(
        { error: "Email already verified" },
        { status: 400 }
      );
    }

    // Send verification email AFTER response using Next.js after()
    // This makes the response instant (no waiting for SMTP)
    after(async () => {
      try {
        await sendEmail({
          to: email,
          subject: "Verify your email",
          html: getEmailTemplate("email-verification", user.id),
        });
      } catch (error) {
        // Log error but don't fail the request
        console.error("[Verification Email Error]", {
          email,
          error: error instanceof Error ? error.message : error,
        });
        // Track error with Sentry
        Sentry.captureException(error, {
          tags: { type: "email", action: "verification" },
          extra: { email },
        });
      }
    });

    // Respond immediately - email sends in background
    return Response.json({ success: true });
  } catch (error) {
    console.error("[API Error]", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
