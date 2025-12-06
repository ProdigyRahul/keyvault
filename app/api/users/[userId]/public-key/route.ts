import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

/**
 * GET /api/users/[userId]/public-key
 * Fetch a user's RSA public key for key wrapping
 * Used when adding members to projects
 *
 * Security: Only allows fetching public keys for users who share
 * at least one organization with the requester (or self)
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const session = await auth.api.getSession({
      headers: req.headers,
    });

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { userId } = await params;

    if (!userId) {
      return NextResponse.json(
        { error: "User ID is required" },
        { status: 400 }
      );
    }

    // Allow fetching own public key
    if (userId !== session.user.id) {
      // Check if requester shares at least one organization with target user
      const sharedOrg = await prisma.organizationMember.findFirst({
        where: {
          userId: userId,
          deletedAt: null,
          organization: {
            members: {
              some: {
                userId: session.user.id,
                deletedAt: null,
              },
            },
          },
        },
        select: { id: true },
      });

      if (!sharedOrg) {
        return NextResponse.json(
          { error: "Access denied" },
          { status: 403 }
        );
      }
    }

    // Fetch user's RSA public key from UserKeyPair table
    const keypair = await prisma.userKeyPair.findUnique({
      where: { userId },
      select: {
        userId: true,
        publicKeySpkiB64: true,
      },
    });

    if (!keypair) {
      return NextResponse.json(
        { error: "User does not have an RSA key pair" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      userId: keypair.userId,
      rsaPublicKeySpki: keypair.publicKeySpkiB64,
    });
  } catch (error) {
    console.error("Error fetching user public key:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
