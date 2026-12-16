/**
 * CLI User Info Endpoint
 * GET - Get user info and vault unlock data
 *
 * Supports both session auth (web) and token auth (CLI)
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { authenticateToken, isTokenAuthError, isTokenAuthSuccess } from "@/lib/auth/token-auth";

/**
 * GET /api/cli/user - Get user info for CLI
 */
export async function GET(request: NextRequest) {
  // Try token auth first (CLI), fall back to session auth (web)
  const tokenResult = await authenticateToken(request);

  let userId: string;

  if (isTokenAuthSuccess(tokenResult)) {
    userId = tokenResult.user.id;
  } else if (isTokenAuthError(tokenResult)) {
    return NextResponse.json(
      { error: tokenResult.error, message: tokenResult.message },
      { status: 401 }
    );
  } else {
    // No token, try session auth
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    userId = session.user.id;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        wrappedVaultKey: true,
        wrappedKeyIV: true,
        kdfSalt: true,
        kdfIterations: true,
        kdfAlgorithm: true,
        hasSetMasterPassword: true,
        currentPlan: true,
        trialEndsAt: true,
        subscriptionStatus: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (!user.hasSetMasterPassword) {
      return NextResponse.json(
        {
          error: "vault_not_setup",
          message: "Please set up your master password at https://keyvault.space/onboarding/master-password"
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      id: user.id,
      email: user.email,
      name: user.name,
      wrappedVaultKey: user.wrappedVaultKey,
      wrappedKeyIV: user.wrappedKeyIV,
      kdfSalt: user.kdfSalt,
      kdfIterations: user.kdfIterations,
      kdfAlgorithm: user.kdfAlgorithm,
      plan: user.currentPlan,
      trialEndsAt: user.trialEndsAt,
      subscriptionStatus: user.subscriptionStatus,
    });

  } catch (error) {
    console.error("Get CLI user error:", error);
    return NextResponse.json({ error: "Failed to get user info" }, { status: 500 });
  }
}
