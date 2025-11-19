import { NextRequest, NextResponse} from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

/**
 * GET /api/users/[userId]/keypair
 * Get a user's public key (for key sharing)
 * Must be a member of the same organization
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { userId } = await params;

  try {
    // Check if both users are members of the same organization
    const sharedOrgs = await prisma.organizationMember.findFirst({
      where: {
        AND: [
          { userId: session.user.id, deletedAt: null },
          {
            organization: {
              members: {
                some: {
                  userId: userId,
                  deletedAt: null,
                },
              },
            },
          },
        ],
      },
    });

    if (!sharedOrgs) {
      return NextResponse.json(
        { error: "User not found in your organizations" },
        { status: 403 }
      );
    }

    // Fetch public key only
    const keyPair = await prisma.userKeyPair.findUnique({
      where: { userId },
      select: {
        publicKeySpkiB64: true,
        algorithm: true,
      },
    });

    if (!keyPair) {
      return NextResponse.json(
        { error: "User has not generated a keypair yet" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      publicKeySpkiB64: keyPair.publicKeySpkiB64,
      algorithm: keyPair.algorithm,
    });
  } catch (error) {
    console.error("Get user keypair error:", error);
    return NextResponse.json(
      { error: "Failed to fetch keypair" },
      { status: 500 }
    );
  }
}
