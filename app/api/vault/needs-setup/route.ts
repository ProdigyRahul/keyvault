/**
 * GET /api/vault/needs-setup
 * Check if user has set up their master password
 * Used by dashboard to determine if vault unlock modal should be shown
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

    // Check if user has set master password
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { hasSetMasterPassword: true },
    });

    return NextResponse.json({
      needsSetup: !user?.hasSetMasterPassword,
    });
  } catch (error) {
    console.error('Needs setup check error:', error);
    return NextResponse.json(
      { error: 'Failed to check setup status' },
      { status: 500 }
    );
  }
}
