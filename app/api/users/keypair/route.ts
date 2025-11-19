import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { z } from "zod";

const createKeypairSchema = z.object({
  publicKeySpkiB64: z.string(),
  encryptedPrivatePkcs8B64: z.string(),
  encryptedPrivateIVB64: z.string(),
});

/**
 * GET /api/users/keypair
 * Get current user's RSA keypair (for checking if exists)
 */
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const keyPair = await prisma.userKeyPair.findUnique({
      where: { userId: session.user.id },
      select: {
        id: true,
        algorithm: true,
        publicKeySpkiB64: true,
        encryptedPrivatePkcs8B64: true,
        encryptedPrivateIVB64: true,
        createdAt: true,
      },
    });

    if (!keyPair) {
      return NextResponse.json({ exists: false });
    }

    return NextResponse.json({
      exists: true,
      keyPair,
    });
  } catch (error) {
    console.error("Get keypair error:", error);
    return NextResponse.json(
      { error: "Failed to fetch keypair" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/users/keypair
 * Create RSA keypair for current user
 */
export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const validation = createKeypairSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    const { publicKeySpkiB64, encryptedPrivatePkcs8B64, encryptedPrivateIVB64 } =
      validation.data;

    // Check if keypair already exists (idempotent)
    const existingKeyPair = await prisma.userKeyPair.findUnique({
      where: { userId: session.user.id },
    });

    if (existingKeyPair) {
      return NextResponse.json({
        success: true,
        alreadyExists: true,
        message: "Keypair already exists",
        keyPairId: existingKeyPair.id,
      });
    }

    // Create keypair
    const keyPair = await prisma.userKeyPair.create({
      data: {
        userId: session.user.id,
        algorithm: "RSA-OAEP-3072/SHA-256",
        publicKeySpkiB64,
        encryptedPrivatePkcs8B64,
        encryptedPrivateIVB64,
      },
    });

    return NextResponse.json({
      success: true,
      keyPairId: keyPair.id,
    });
  } catch (error) {
    console.error("Create keypair error:", error);
    return NextResponse.json(
      { error: "Failed to create keypair" },
      { status: 500 }
    );
  }
}
