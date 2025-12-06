/**
 * POST /api/vault/validate-recovery-key
 * Validate recovery key against stored hash
 * Returns recovery materials if valid (for client-side vault unlock)
 *
 * SECURITY: Same rate limiting as master password unlock (3 attempts, 5-min lockout)
 * Recovery key is never stored - only its hash is compared
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { createHash } from 'crypto';

const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes
const MAX_FAILED_ATTEMPTS = 3;

export async function POST(request: NextRequest) {
  try {
    // Authenticate user
    const session = await auth.api.getSession({ headers: request.headers });

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Parse request body
    const body = await request.json();
    const { recoveryKey } = body;

    if (!recoveryKey || typeof recoveryKey !== 'string') {
      return NextResponse.json(
        { error: 'Recovery key is required' },
        { status: 400 }
      );
    }

    // Normalize recovery key: uppercase, trim, ensure proper format
    const normalizedKey = recoveryKey.trim().toUpperCase();

    // Get user data with recovery hash and lockout status
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        recoveryKeyHash: true,
        wrappedVaultKeyByRecovery: true,
        wrappedKeyIVByRecovery: true,
        kdfSalt: true,
        kdfIterations: true,
        failedUnlockAttempts: true,
        lockedUntil: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Check if account is locked (shares lockout with master password)
    if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
      const remainingSeconds = Math.ceil(
        (new Date(user.lockedUntil).getTime() - Date.now()) / 1000
      );
      return NextResponse.json(
        {
          error: 'Account locked',
          locked: true,
          lockedUntil: user.lockedUntil,
          remainingSeconds,
        },
        { status: 429 }
      );
    }

    // Check if recovery key was set up
    if (!user.recoveryKeyHash || !user.wrappedVaultKeyByRecovery || !user.wrappedKeyIVByRecovery) {
      return NextResponse.json(
        { error: 'Recovery key not set up for this account' },
        { status: 400 }
      );
    }

    // Hash the provided recovery key (same method as during setup)
    const recoveryKeyHash = createHash('sha256')
      .update(normalizedKey)
      .digest('hex');

    // Compare hashes
    const isValid = recoveryKeyHash === user.recoveryKeyHash;

    if (!isValid) {
      // Increment failed attempts (shares counter with master password)
      const newFailedAttempts = (user.failedUnlockAttempts || 0) + 1;

      if (newFailedAttempts >= MAX_FAILED_ATTEMPTS) {
        const lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);

        await prisma.user.update({
          where: { id: session.user.id },
          data: {
            failedUnlockAttempts: newFailedAttempts,
            lockedUntil,
          },
        });

        return NextResponse.json(
          {
            valid: false,
            error: 'Too many failed attempts. Account locked for 5 minutes.',
            locked: true,
            lockedUntil,
            remainingSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000),
          },
          { status: 429 }
        );
      }

      await prisma.user.update({
        where: { id: session.user.id },
        data: {
          failedUnlockAttempts: newFailedAttempts,
        },
      });

      return NextResponse.json({
        valid: false,
        error: 'Invalid recovery key',
        attemptsRemaining: MAX_FAILED_ATTEMPTS - newFailedAttempts,
      });
    }

    // Valid! Reset failed attempts
    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        failedUnlockAttempts: 0,
        lockedUntil: null,
      },
    });

    // Return recovery materials for client-side decryption
    return NextResponse.json({
      valid: true,
      wrappedVaultKeyByRecovery: user.wrappedVaultKeyByRecovery,
      wrappedKeyIVByRecovery: user.wrappedKeyIVByRecovery,
      kdfSalt: user.kdfSalt,
      kdfIterations: user.kdfIterations,
    });
  } catch (error) {
    console.error('Validate recovery key error:', error);
    return NextResponse.json(
      { error: 'Failed to validate recovery key' },
      { status: 500 }
    );
  }
}
