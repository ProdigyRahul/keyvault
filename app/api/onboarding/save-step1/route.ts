/**
 * POST /api/onboarding/save-step1
 * Save user type selection (solo vs company)
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { headers } from 'next/headers';
import prisma from '@/lib/db';
import { validateStep1 } from '@/lib/onboarding/validation';

export async function POST(request: NextRequest) {
  try {
    // Get current session
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Parse request body
    const body = await request.json();
    const { userType } = body;

    // Validate input
    const validation = validateStep1({ userType });
    if (!validation.isValid) {
      return NextResponse.json(
        { error: 'Validation failed', errors: validation.errors },
        { status: 400 }
      );
    }

    // Save to database
    const updatedUser = await prisma.user.update({
      where: { id: session.user.id },
      data: {
        userType,
        onboardingStep: 1, // Mark Step 1 as completed
      },
      select: {
        id: true,
        userType: true,
        onboardingStep: true,
      },
    });

    return NextResponse.json({
      success: true,
      user: updatedUser,
    });
  } catch (error) {
    console.error('Failed to save Step 1 data:', error);
    return NextResponse.json(
      { error: 'Failed to save user type' },
      { status: 500 }
    );
  }
}
