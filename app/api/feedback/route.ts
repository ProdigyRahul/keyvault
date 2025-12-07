import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";

const feedbackSchema = z.object({
  type: z.enum(["BUG", "FEATURE"]),
  title: z.string().min(5, "Title must be at least 5 characters").max(200),
  description: z
    .string()
    .min(20, "Description must be at least 20 characters")
    .max(5000),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional().nullable(),
  stepsToReproduce: z.string().max(3000).optional().nullable(),
  expectedBehavior: z.string().max(2000).optional().nullable(),
  currentBehavior: z.string().max(2000).optional().nullable(),
  imageUrls: z.array(z.string().url()).max(5).default([]),
  pageUrl: z.string().max(500).optional().nullable(),
  browserInfo: z.string().max(500).optional().nullable(),
});

// POST - Create feedback
export async function POST(request: NextRequest) {
  try {
    // Auth check
    const session = await auth.api.getSession({ headers: request.headers });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Rate limiting: 10 feedback submissions per hour
    const rateLimitKey = `feedback:${session.user.id}`;
    if (!(await checkRateLimit(rateLimitKey, 10, 3600))) {
      return NextResponse.json(
        { error: "Too many feedback submissions. Please try again later." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const validation = feedbackSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const {
      type,
      title,
      description,
      priority,
      stepsToReproduce,
      expectedBehavior,
      currentBehavior,
      imageUrls,
      pageUrl,
      browserInfo,
    } = validation.data;

    // Create feedback record
    const feedback = await prisma.feedback.create({
      data: {
        type,
        title,
        description,
        priority: type === "BUG" ? priority : null,
        stepsToReproduce: type === "BUG" ? stepsToReproduce : null,
        expectedBehavior: type === "BUG" ? expectedBehavior : null,
        currentBehavior: type === "BUG" ? currentBehavior : null,
        imageUrls: imageUrls || [],
        pageUrl,
        browserInfo,
        userId: session.user.id,
      },
      select: {
        id: true,
        type: true,
        title: true,
        status: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      feedback,
      message:
        type === "BUG"
          ? "Thank you for reporting this bug! We'll look into it."
          : "Thank you for your feature suggestion! We appreciate your input.",
    });
  } catch (error) {
    console.error("Create feedback error:", error);
    Sentry.captureException(error, {
      tags: { type: "feedback", action: "create" },
    });
    return NextResponse.json(
      { error: "Failed to submit feedback" },
      { status: 500 }
    );
  }
}

// GET - List user's feedback
export async function GET(request: NextRequest) {
  try {
    // Auth check
    const session = await auth.api.getSession({ headers: request.headers });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") || "1");
    const limit = Math.min(parseInt(searchParams.get("limit") || "10"), 50);
    const skip = (page - 1) * limit;

    const [feedback, total] = await Promise.all([
      prisma.feedback.findMany({
        where: { userId: session.user.id },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        select: {
          id: true,
          type: true,
          title: true,
          description: true,
          priority: true,
          status: true,
          imageUrls: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.feedback.count({ where: { userId: session.user.id } }),
    ]);

    return NextResponse.json({
      feedback,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Get feedback error:", error);
    Sentry.captureException(error, {
      tags: { type: "feedback", action: "list" },
    });
    return NextResponse.json(
      { error: "Failed to fetch feedback" },
      { status: 500 }
    );
  }
}
