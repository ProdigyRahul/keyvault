/**
 * Change Password API
 * POST /api/users/me/change-password
 *
 * Uses better-auth's built-in changePassword functionality
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { z } from "zod";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
  revokeOtherSessions: z.boolean().optional().default(false),
});

export async function POST(request: NextRequest) {
  try {
    // First verify the user is authenticated
    const session = await auth.api.getSession({ headers: request.headers });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Check if user has a password account
    const account = await prisma.account.findFirst({
      where: {
        userId: session.user.id,
        providerId: "credential",
      },
    });

    if (!account) {
      return NextResponse.json(
        {
          error: "No password set",
          message: "You signed up with a social provider and don't have a password. Use 'Forgot Password' to set one."
        },
        { status: 400 }
      );
    }

    // Parse and validate request body
    const body = await request.json();
    const validation = changePasswordSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0].message },
        { status: 400 }
      );
    }

    const { currentPassword, newPassword, revokeOtherSessions } = validation.data;

    // Use better-auth's changePassword API
    try {
      const result = await auth.api.changePassword({
        body: {
          currentPassword,
          newPassword,
          revokeOtherSessions,
        },
        headers: request.headers,
      });

      return NextResponse.json({
        success: true,
        message: "Password changed successfully",
      });
    } catch (authError: unknown) {
      // Better-auth throws errors for invalid current password
      const errorMessage = authError instanceof Error ? authError.message : "Invalid current password";

      // Check if it's an invalid password error
      if (errorMessage.toLowerCase().includes("invalid") ||
          errorMessage.toLowerCase().includes("incorrect") ||
          errorMessage.toLowerCase().includes("password")) {
        return NextResponse.json(
          { error: "Current password is incorrect" },
          { status: 400 }
        );
      }

      throw authError;
    }
  } catch (error) {
    console.error("Change password error:", error);
    return NextResponse.json(
      { error: "Failed to change password" },
      { status: 500 }
    );
  }
}
