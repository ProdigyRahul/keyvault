/**
 * POST /api/vault/reset-master-password
 * Update wrapped vault key with new master password materials
 * Called after successful recovery key validation + new password entry
 *
 * SECURITY: This endpoint NEVER receives the plaintext password.
 * It only receives encrypted materials generated client-side.
 * The vault key is decrypted with recovery key and re-wrapped with new password - all client-side.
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
      kdfIterations,
    } = body;

    // Validate required fields
    if (!wrappedVaultKey || !wrappedKeyIV || !kdfSalt) {
      return NextResponse.json(
        { error: 'Missing required encryption fields' },
        { status: 400 }
      );
    }

    // Validate kdfIterations range (200k to 2M)
    if (kdfIterations && (kdfIterations < 200000 || kdfIterations > 2000000)) {
      return NextResponse.json(
        { error: 'Invalid kdfIterations (must be 200,000 - 2,000,000)' },
        { status: 400 }
      );
    }

    // Verify user exists and has recovery set up
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        hasSetMasterPassword: true,
        recoveryKeyHash: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    if (!user.recoveryKeyHash) {
      return NextResponse.json(
        { error: 'Recovery key not set up. Cannot reset password.' },
        { status: 400 }
      );
    }

    // Update wrapped vault key materials (new password wrapping)
    // Keep recovery key materials unchanged
    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        wrappedVaultKey,
        wrappedKeyIV,
        kdfSalt,
        kdfIterations: kdfIterations || 600000,
        kdfAlgorithm: 'PBKDF2-HMAC-SHA256',
        // Clear lockout on successful password reset
        failedUnlockAttempts: 0,
        lockedUntil: null,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Reset master password error:', error);
    return NextResponse.json(
      { error: 'Failed to reset master password' },
      { status: 500 }
    );
  }
}
