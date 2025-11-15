/**
 * POST /api/onboarding/skip-step2
 * Skip profile information step (no data saved, just progress tracking)
 */

import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { headers } from 'next/headers';
import prisma from '@/lib/db';

export async function POST() {
  try {
    // Get current session
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Fetch user to verify Step 1 is completed
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { userType: true, onboardingStep: true },
    });

    if (!user || !user.userType) {
      return NextResponse.json(
        { error: 'User type not set. Please complete Step 1 first.' },
        { status: 400 }
      );
    }

    // Just update the onboarding step to 2 (skipped, but mark as progressed)
    const updatedUser = await prisma.user.update({
      where: { id: session.user.id },
      data: {
        onboardingStep: 2, // Mark Step 2 as completed (skipped)
      },
      select: {
        id: true,
        userType: true,
        onboardingStep: true,
      },
    });

    return NextResponse.json({
      success: true,
      skipped: true,
      user: updatedUser,
    });
  } catch (error) {
    console.error('Failed to skip Step 2:', error);
    return NextResponse.json(
      { error: 'Failed to skip profile step' },
      { status: 500 }
    );
  }
}
