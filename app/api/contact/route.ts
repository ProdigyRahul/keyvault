import { NextRequest, NextResponse } from "next/server";
import { after } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/email";
import { getContactFormEmailTemplate } from "@/lib/email-templates";
import * as Sentry from "@sentry/nextjs";

const contactSchema = z.object({
  name: z
    .string()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name is too long"),
  email: z.string().email("Please enter a valid email address"),
  phone: z
    .string()
    .max(20, "Phone number is too long")
    .optional()
    .nullable()
    .transform((val) => val || undefined),
  message: z
    .string()
    .min(10, "Message must be at least 10 characters")
    .max(2000, "Message is too long"),
});

// Recipient email for contact form submissions
const CONTACT_EMAIL = "rahulmistry.sde@gmail.com";

function getClientIP(request: NextRequest): string {
  // Try various headers for the real IP (in order of preference)
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    // x-forwarded-for can contain multiple IPs, take the first one
    return forwardedFor.split(",")[0].trim();
  }

  const realIP = request.headers.get("x-real-ip");
  if (realIP) {
    return realIP;
  }

  // Vercel-specific header
  const vercelForwardedFor = request.headers.get("x-vercel-forwarded-for");
  if (vercelForwardedFor) {
    return vercelForwardedFor.split(",")[0].trim();
  }

  // Fallback for local development
  return "127.0.0.1";
}

export async function POST(request: NextRequest) {
  try {
    // Get client IP for rate limiting
    const clientIP = getClientIP(request);

    // Rate limiting: 5 submissions per hour per IP
    const rateLimitKey = `contact:${clientIP}`;
    if (!(await checkRateLimit(rateLimitKey, 5, 3600))) {
      return NextResponse.json(
        { error: "Too many submissions. Please try again later." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const validation = contactSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { name, email, phone, message } = validation.data;

    // Send email asynchronously (non-blocking)
    after(async () => {
      try {
        const html = getContactFormEmailTemplate({
          name,
          email,
          phone,
          message,
        });

        const result = await sendEmail({
          to: CONTACT_EMAIL,
          subject: `New Contact Form Submission from ${name}`,
          html,
        });

        if (!result.success) {
          console.error("Failed to send contact form email:", result.error);
          Sentry.captureException(result.error, {
            tags: { type: "contact", action: "email_send" },
            extra: { name, email },
          });
        }
      } catch (error) {
        console.error("Contact form email error:", error);
        Sentry.captureException(error, {
          tags: { type: "contact", action: "email_send" },
          extra: { name, email },
        });
      }
    });

    // Return success immediately (email sends in background)
    return NextResponse.json({
      success: true,
      message: "Thank you for reaching out! We'll get back to you shortly.",
    });
  } catch (error) {
    console.error("Contact form error:", error);
    Sentry.captureException(error, {
      tags: { type: "contact", action: "submit" },
    });
    return NextResponse.json(
      { error: "Failed to submit contact form" },
      { status: 500 }
    );
  }
}
