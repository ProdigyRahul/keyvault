import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

/**
 * POST /api/organizations/create-default
 * Create default organization after onboarding completion
 *
 * This endpoint is idempotent - can be called multiple times safely
 *
 * Body: {
 *   wrappedOrgVaultKey: string,  // Base64 org vault key encrypted with personal vault key
 *   wrappedOrgVaultKeyIV: string,  // Base64 IV
 *   kdfSalt: string  // Base64 salt (for future re-wrapping)
 * }
 */
export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // 1. Check if user already has default org (idempotent)
    const existingOrg = await prisma.organization.findFirst({
      where: { ownerId: session.user.id },
    });

    if (existingOrg) {
      return NextResponse.json({
        success: true,
        alreadyExists: true,
        organizationId: existingOrg.id,
      });
    }

    // 2. Get user info for org name
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        name: true,
        userType: true,
        companyName: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // 3. Determine org name
    let orgName: string;
    if (user.userType === "company" && user.companyName) {
      orgName = user.companyName;
    } else {
      const firstName = user.name?.split(" ")[0] || "User";
      orgName = `${firstName}'s Workspace`;
    }

    // 4. Receive wrapped org vault key from client
    const body = await request.json();
    const { wrappedOrgVaultKey, wrappedOrgVaultKeyIV, kdfSalt } = body;

    if (!wrappedOrgVaultKey || !wrappedOrgVaultKeyIV || !kdfSalt) {
      return NextResponse.json(
        { error: "Missing encrypted vault key or KDF params" },
        { status: 400 }
      );
    }

    // 5. Create organization and user vault key in transaction
    const organization = await prisma.$transaction(async (tx) => {
      // Create organization
      const org = await tx.organization.create({
        data: {
          name: orgName,
          ownerId: session.user.id,
        },
      });

      // Create organization membership for owner
      await tx.organizationMember.create({
        data: {
          organizationId: org.id,
          userId: session.user.id,
          role: "OWNER",
        },
      });

      // Create user vault key entry (wrapped org vault key)
      await tx.userVaultKey.create({
        data: {
          userId: session.user.id,
          organizationId: org.id,
          wrappedVaultKey: wrappedOrgVaultKey,
          wrappedKeyIV: wrappedOrgVaultKeyIV,
          kdfSalt,
          kdfAlgorithm: "PBKDF2-HMAC-SHA256",
          kdfIterations: 600000,
        },
      });

      return org;
    });

    return NextResponse.json({
      success: true,
      organization: {
        id: organization.id,
        name: organization.name,
      },
    });
  } catch (error) {
    console.error("Create default organization error:", error);
    return NextResponse.json(
      { error: "Failed to create organization" },
      { status: 500 }
    );
  }
}
