/**
 * GET /api/vault/get-wrapped-key
 * Retrieve wrapped vault key and KDF parameters for unlock
 * Used by unlock modal to get encrypted materials for client-side decryption
 *
 * SECURITY: If lockout has expired, resets the attempt counter and clears
 * the lockout timestamp to give the user fresh attempts.
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    // Authenticate user
    const session = await auth.api.getSession({ headers: request.headers });

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Check if user is locked out
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        wrappedVaultKey: true,
        wrappedKeyIV: true,
        kdfSalt: true,
        kdfAlgorithm: true,
        kdfIterations: true,
        hasSetMasterPassword: true,
        lockedUntil: true,
        failedUnlockAttempts: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    if (!user.hasSetMasterPassword || !user.wrappedVaultKey) {
      return NextResponse.json(
        { error: 'Vault not set up' },
        { status: 400 }
      );
    }

    // Check if account is currently locked
    if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
      const remainingSeconds = Math.ceil(
        (new Date(user.lockedUntil).getTime() - Date.now()) / 1000
      );
      return NextResponse.json(
        {
          error: 'Account locked',
          lockedUntil: user.lockedUntil,
          remainingSeconds,
        },
        { status: 429 }
      );
    }

    // TIME-BASED RESET: If lockout has expired, proactively reset the counter.
    // This gives users a clean state when they load the unlock page after lockout expires.
    if (user.lockedUntil && new Date(user.lockedUntil) <= new Date()) {
      await prisma.user.update({
        where: { id: session.user.id },
        data: {
          failedUnlockAttempts: 0,
          lockedUntil: null,
        },
      });
    }

    // Return encrypted materials (safe to send - they're encrypted!)
    return NextResponse.json({
      wrappedVaultKey: user.wrappedVaultKey,
      wrappedKeyIV: user.wrappedKeyIV,
      kdfSalt: user.kdfSalt,
      kdfAlgorithm: user.kdfAlgorithm,
      kdfIterations: user.kdfIterations,
    });
  } catch (error) {
    console.error('Get wrapped key error:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve vault key' },
      { status: 500 }
    );
  }
}
