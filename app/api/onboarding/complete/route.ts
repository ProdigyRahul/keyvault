/**
 * POST /api/onboarding/complete
 * Mark onboarding as complete (Step 4 of 4-step onboarding flow)
 * Also assigns 14-day Pro trial for new users
 * Idempotent: Safe to retry
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { PlanType } from '@/lib/generated/prisma';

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
        currentPlan: true,
        trialEndsAt: true,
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

    // Determine if we should assign trial
    // Only assign trial if:
    // 1. User hasn't completed onboarding before (first time)
    // 2. User is on FREE plan (not already upgraded or on trial)
    // 3. User has never had a trial (trialEndsAt is null)
    const shouldAssignTrial =
      !user.hasCompletedOnboarding &&
      user.currentPlan === PlanType.FREE &&
      !user.trialEndsAt;

    // Prepare update data
    const updateData: {
      hasCompletedOnboarding: boolean;
      onboardingStep: null;
      currentPlan?: PlanType;
      trialStartedAt?: Date;
      trialEndsAt?: Date;
    } = {
      hasCompletedOnboarding: true,
      onboardingStep: null,
    };

    // Assign 14-day Pro trial for new users
    if (shouldAssignTrial) {
      const now = new Date();
      const trialEnd = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000); // 14 days

      updateData.currentPlan = PlanType.PRO_TRIAL;
      updateData.trialStartedAt = now;
      updateData.trialEndsAt = trialEnd;
    }

    // Mark onboarding as complete (idempotent)
    await prisma.user.update({
      where: { id: session.user.id, deletedAt: null },
      data: updateData,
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
