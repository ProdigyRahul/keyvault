/**
 * POST /api/vault/validate-recovery-key
 * Validate recovery key against stored hash
 * Returns recovery materials if valid (for client-side vault unlock)
 *
 * SECURITY: Same rate limiting as master password unlock (5 attempts, 5-min lockout)
 * Implements time-based reset - if the lockout window has expired,
 * the attempt counter resets to give the user fresh attempts.
 * Recovery key is never stored - only its hash is compared
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { createHash } from 'crypto';
import {
  MAX_FAILED_ATTEMPTS,
  LOCKOUT_DURATION_MS,
  LOCKOUT_DURATION_SECONDS,
} from '@/lib/vault/rate-limit';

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

    // Check if account is currently locked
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

    // TIME-BASED RESET: If lockout has expired, reset the counter.
    // This fixes the "sticky lockout" bug where users would get immediately
    // locked again on their first attempt after the lockout period expired.
    let currentAttempts = user.failedUnlockAttempts || 0;

    if (user.lockedUntil && new Date(user.lockedUntil) <= new Date()) {
      // Lockout has expired - reset the counter for fresh attempts
      currentAttempts = 0;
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
      // Increment failed attempts using reset-aware counter
      const newFailedAttempts = currentAttempts + 1;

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
            remainingSeconds: LOCKOUT_DURATION_SECONDS,
          },
          { status: 429 }
        );
      }

      // Increment failed attempts (not locked yet)
      // Also clear expired lockedUntil if we reset the counter
      await prisma.user.update({
        where: { id: session.user.id },
        data: {
          failedUnlockAttempts: newFailedAttempts,
          // Clear expired lockout timestamp for clean state
          lockedUntil: currentAttempts === 0 ? null : undefined,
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
