/**
 * POST /api/onboarding/complete
 * Mark onboarding as complete (Step 3 of onboarding)
 * Idempotent: Safe to retry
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

    // Mark onboarding as complete (idempotent)
    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        hasCompletedOnboarding: true,
        onboardingStep: null, // Clear onboarding step (completed)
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
