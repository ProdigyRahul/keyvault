import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

/**
 * GET /api/users/me/crypto
 * Get current user's cryptographic parameters (kdfSalt, kdfAlgorithm, kdfIterations)
 * Used during key share completion to re-wrap project keys
 */
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        kdfSalt: true,
        kdfAlgorithm: true,
        kdfIterations: true,
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    // Also fetch user's org vault keys (for unlock flow)
    const orgKeys = await prisma.userVaultKey.findMany({
      where: {
        userId: session.user.id,
        deletedAt: null,
      },
      select: {
        organizationId: true,
        wrappedVaultKey: true,
        wrappedKeyIV: true,
      },
    });

    // Return cryptographic parameters and org keys
    return NextResponse.json({
      kdfSalt: user.kdfSalt,
      kdfAlgorithm: user.kdfAlgorithm,
      kdfIterations: user.kdfIterations,
      orgKeys: orgKeys,
    });
  } catch (error) {
    console.error("Get user crypto data error:", error);
    return NextResponse.json(
      { error: "Failed to fetch cryptographic parameters" },
      { status: 500 }
    );
  }
}
