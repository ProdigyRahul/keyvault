/**
 * POST /api/vault/unlock-success
 * Reset failed unlock attempts and update lastUnlockAt timestamp
 * Called after successful vault unlock (correct master password)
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

    // Reset failed attempts and update last unlock timestamp
    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        failedUnlockAttempts: 0,
        lockedUntil: null,
        lastUnlockAt: new Date(),
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Unlock success error:', error);
    return NextResponse.json(
      { error: 'Failed to reset unlock attempts' },
      { status: 500 }
    );
  }
}
