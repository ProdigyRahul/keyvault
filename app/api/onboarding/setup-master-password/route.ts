/**
 * POST /api/onboarding/setup-master-password
 * Save wrapped vault key and recovery key materials (Step 2 of onboarding)
 * Idempotent: Safe to retry, won't duplicate data
 *
 * SECURITY: This endpoint NEVER receives the plaintext master password.
 * It only receives encrypted materials generated client-side.
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    // Authenticate user
    const session = await auth.api.getSession({ headers: request.headers });

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Parse request body
    const body = await request.json();
    const {
      wrappedVaultKey,
      wrappedKeyIV,
      kdfSalt,
      kdfAlgorithm,
      kdfIterations,
      recoveryKeyHash,
      wrappedVaultKeyByRecovery,
      wrappedKeyIVByRecovery,
    } = body;

    // Validate required fields
    if (
      !wrappedVaultKey ||
      !wrappedKeyIV ||
      !kdfSalt ||
      !recoveryKeyHash ||
      !wrappedVaultKeyByRecovery ||
      !wrappedKeyIVByRecovery
    ) {
      return NextResponse.json(
        { error: 'Missing required encryption fields' },
        { status: 400 }
      );
    }

    // Validate kdfIterations range (200k to 2M)
    if (kdfIterations < 200000 || kdfIterations > 2000000) {
      return NextResponse.json(
        { error: 'Invalid kdfIterations (must be 200,000 - 2,000,000)' },
        { status: 400 }
      );
    }

    // IDEMPOTENT: Check if user already has master password set
    const existingUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { hasSetMasterPassword: true, wrappedVaultKey: true },
    });

    if (existingUser?.hasSetMasterPassword && existingUser.wrappedVaultKey) {
      // Already set up, return success (idempotent behavior)
      return NextResponse.json({ success: true, alreadySet: true });
    }

    // Update user record with encrypted materials
    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        wrappedVaultKey,
        wrappedKeyIV,
        kdfSalt,
        kdfAlgorithm: kdfAlgorithm || 'PBKDF2-HMAC-SHA256',
        kdfIterations: kdfIterations || 600000,
        hasSetMasterPassword: true,
        recoveryKeyHash,
        wrappedVaultKeyByRecovery,
        wrappedKeyIVByRecovery,
        onboardingStep: 3, // Mark Step 3 as completed
      },
    });

    return NextResponse.json({ success: true, alreadySet: false });
  } catch (error) {
    console.error('Setup master password error:', error);
    return NextResponse.json(
      { error: 'Failed to save vault encryption materials' },
      { status: 500 }
    );
  }
}
