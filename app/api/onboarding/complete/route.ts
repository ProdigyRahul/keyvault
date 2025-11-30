/**
 * POST /api/onboarding/complete
 * Mark onboarding as complete (Step 4 of 4-step onboarding flow)
 * Idempotent: Safe to retry
 *
 * Note: Pro trial is now handled via DodoPayments native trials at checkout time.
 * Users can start a trial from the billing page after completing onboarding.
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

    // Check precondition: user must have set master password (Step 3)
    const user = await prisma.user.findUnique({
      where: { id: session.user.id, deletedAt: null },
      select: {
        hasSetMasterPassword: true,
        onboardingStep: true,
        hasCompletedOnboarding: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    if (!user.hasSetMasterPassword) {
      return NextResponse.json(
        { error: 'Must complete master password setup before completing onboarding' },
        { status: 400 }
      );
    }

    // Mark onboarding as complete (idempotent)
    await prisma.user.update({
      where: { id: session.user.id, deletedAt: null },
      data: {
        hasCompletedOnboarding: true,
        onboardingStep: null,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Complete onboarding error:', error);
    return NextResponse.json(
      { error: 'Failed to complete onboarding' },
      { status: 500 }
    );
  }
}
