/**
 * POST /api/vault/unlock-failed
 * Increment failed unlock attempts, lock account if >= 3 attempts
 * Called after failed vault unlock (wrong master password)
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';

const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes
const MAX_FAILED_ATTEMPTS = 3;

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

    // Check if account is already locked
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

    const newFailedAttempts = (user.failedUnlockAttempts || 0) + 1;

    // Lock account if >= 3 failed attempts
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
        remainingSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000),
      });
    }

    // Increment failed attempts (not locked yet)
    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        failedUnlockAttempts: newFailedAttempts,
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
