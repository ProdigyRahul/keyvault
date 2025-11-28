/**
 * POST /api/onboarding/save-step2
 * Save profile information (conditional based on user type)
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { headers } from 'next/headers';
import prisma from '@/lib/db';
import { validateStep2 } from '@/lib/onboarding/validation';

export async function POST(request: NextRequest) {
  try {
    // Get current session
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Fetch user type from database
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

    // Parse request body
    const body = await request.json();
    const {
      primaryGoal,
      apiKeyCount,
      interestedIntegrations,
      companyName,
      teamSizeRange,
      userRole,
      primaryUseCase,
    } = body;

    // Validate input (not skipping, so validation required)
    const validation = validateStep2(
      {
        primaryGoal,
        apiKeyCount,
        interestedIntegrations,
        companyName,
        teamSizeRange,
        userRole,
        primaryUseCase,
      },
      user.userType as 'solo' | 'company'
    );

    if (!validation.isValid) {
      return NextResponse.json(
        { error: 'Validation failed', errors: validation.errors },
        { status: 400 }
      );
    }

    // Prepare update data based on user type
    interface UserUpdateData {
      onboardingStep: number;
      primaryGoal?: string | null;
      apiKeyCount?: string | null;
      interestedIntegrations?: string | null;
      companyName?: string | null;
      teamSizeRange?: string | null;
      userRole?: string | null;
      // Backward compatibility fields
      teamSize?: string | null;
      role?: string | null;
      useCase?: string | null;
    }

    const updateData: UserUpdateData = {
      onboardingStep: 2, // Mark Step 2 as completed
    };

    if (user.userType === 'solo') {
      updateData.primaryGoal = primaryGoal || null;
      updateData.apiKeyCount = apiKeyCount || null;
      updateData.interestedIntegrations = interestedIntegrations
        ? JSON.stringify(interestedIntegrations)
        : null;
    } else if (user.userType === 'company') {
      updateData.primaryGoal = primaryUseCase || null; // Store use case as primaryGoal
      updateData.companyName = companyName || null;
      updateData.teamSizeRange = teamSizeRange || null;
      updateData.userRole = userRole || null;
      updateData.interestedIntegrations = interestedIntegrations
        ? JSON.stringify(interestedIntegrations)
        : null;

      // Keep backward compatibility with old fields
      updateData.teamSize = teamSizeRange || null;
      updateData.role = userRole || null;
      updateData.useCase = primaryUseCase || null;
    }

    // Save to database
    const updatedUser = await prisma.user.update({
      where: { id: session.user.id },
      data: updateData,
      select: {
        id: true,
        userType: true,
        onboardingStep: true,
        primaryGoal: true,
        apiKeyCount: true,
        companyName: true,
        teamSizeRange: true,
        userRole: true,
      },
    });

    return NextResponse.json({
      success: true,
      user: updatedUser,
    });
  } catch (error) {
    console.error('Failed to save Step 2 data:', error);
    return NextResponse.json(
      { error: 'Failed to save profile information' },
      { status: 500 }
    );
  }
}
