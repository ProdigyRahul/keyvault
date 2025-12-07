/**
 * POST /api/vault/unlock-failed
 * Increment failed unlock attempts, lock account if >= 5 attempts
 * Called after failed vault unlock (wrong master password)
 *
 * SECURITY: Implements time-based reset - if the lockout window has expired,
 * the attempt counter resets to give the user fresh attempts.
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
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

    // Get current failed attempts and lock status
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { failedUnlockAttempts: true, lockedUntil: true },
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

    const newFailedAttempts = currentAttempts + 1;

    // Lock account if max attempts reached
    if (newFailedAttempts >= MAX_FAILED_ATTEMPTS) {
      const lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);

      await prisma.user.update({
        where: { id: session.user.id },
        data: {
          failedUnlockAttempts: newFailedAttempts,
          lockedUntil,
        },
      });

      return NextResponse.json({
        locked: true,
        lockedUntil,
        remainingSeconds: LOCKOUT_DURATION_SECONDS,
      });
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
      locked: false,
      failedAttempts: newFailedAttempts,
      attemptsRemaining: MAX_FAILED_ATTEMPTS - newFailedAttempts,
    });
  } catch (error) {
    console.error('Unlock failed error:', error);
    return NextResponse.json(
      { error: 'Failed to record unlock attempt' },
      { status: 500 }
    );
  }
}
