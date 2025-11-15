/**
 * GET /api/onboarding/progress
 * Returns current onboarding step and user type for step guards
 */

import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { headers } from 'next/headers';
import prisma from '@/lib/db';

export async function GET() {
  try {
    // Get current session
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Fetch user's onboarding progress
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        onboardingStep: true,
        userType: true,
        hasCompletedOnboarding: true,
        hasSetMasterPassword: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Determine current step based on database state
    let currentStep: number | null = user.onboardingStep || 0;

    // If onboarding is completed, return null
    if (user.hasCompletedOnboarding) {
      currentStep = null;
    }

    return NextResponse.json({
      currentStep,
      userType: user.userType,
      hasCompletedOnboarding: user.hasCompletedOnboarding,
      hasSetMasterPassword: user.hasSetMasterPassword,
    });
  } catch (error) {
    console.error('Failed to fetch onboarding progress:', error);
    return NextResponse.json(
      { error: 'Failed to fetch onboarding progress' },
      { status: 500 }
    );
  }
}
