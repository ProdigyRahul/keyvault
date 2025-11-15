/**
 * Onboarding Form Validation Utilities
 */

import { Step1Data, Step2Data } from './storage';

/**
 * Validate Step 1 (User Type Selection)
 * Required: Must select user type
 */
export function validateStep1(data: Partial<Step1Data>): {
  isValid: boolean;
  errors: { field: string; message: string }[];
} {
  const errors: { field: string; message: string }[] = [];

  if (!data.userType) {
    errors.push({
      field: 'userType',
      message: 'Please select whether you are a solo developer or part of a company',
    });
  }

  if (data.userType && !['solo', 'company'].includes(data.userType)) {
    errors.push({
      field: 'userType',
      message: 'Invalid user type selected',
    });
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validate Step 2 (Profile Information)
 * Required on Continue: At least the primary field must be filled
 * - Solo: primaryGoal required
 * - Company: primaryUseCase required
 * No validation on Skip
 */
export function validateStep2(
  data: Partial<Step2Data>,
  userType: 'solo' | 'company',
  isSkip: boolean = false
): {
  isValid: boolean;
  errors: { field: string; message: string }[];
} {
  // If skipping, no validation required
  if (isSkip) {
    return { isValid: true, errors: [] };
  }

  const errors: { field: string; message: string }[] = [];

  if (userType === 'solo') {
    if (!data.primaryGoal || data.primaryGoal.trim() === '') {
      errors.push({
        field: 'primaryGoal',
        message: 'Please select your primary goal to continue',
      });
    }
  } else if (userType === 'company') {
    if (!data.primaryUseCase || data.primaryUseCase.trim() === '') {
      errors.push({
        field: 'primaryUseCase',
        message: 'Please select your primary use case to continue',
      });
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Check if Step 2 data has any fields filled
 * Used to determine if user has provided any information
 */
export function hasStep2Data(data: Partial<Step2Data>): boolean {
  return !!(
    data.primaryGoal ||
    data.apiKeyCount ||
    (data.interestedIntegrations && data.interestedIntegrations.length > 0) ||
    data.companyName ||
    data.teamSizeRange ||
    data.userRole ||
    data.primaryUseCase
  );
}

/**
 * Integration options available for both solo and company users
 */
export const INTEGRATION_OPTIONS = [
  { value: 'github-actions', label: 'GitHub Actions' },
  { value: 'vercel', label: 'Vercel' },
  { value: 'docker', label: 'Docker' },
  { value: 'cicd', label: 'CI/CD Pipelines' },
  { value: 'vscode', label: 'VS Code Extension' },
  { value: 'slack', label: 'Slack' },
  { value: 'kubernetes', label: 'Kubernetes' },
] as const;

/**
 * Solo developer: Primary goal options
 */
export const SOLO_GOAL_OPTIONS = [
  { value: 'personal-projects', label: 'Secure my personal projects' },
  { value: 'side-projects', label: 'Manage API keys for side projects' },
  { value: 'freelance', label: 'Freelance/contract work' },
  { value: 'indie-product', label: 'Building an indie product' },
  { value: 'learning', label: 'Learning & experimenting' },
] as const;

/**
 * Solo developer: API key count options
 */
export const API_KEY_COUNT_OPTIONS = [
  { value: 'less-than-10', label: 'Less than 10' },
  { value: '10-25', label: '10-25' },
  { value: '25-50', label: '25-50' },
  { value: '50+', label: '50+' },
] as const;

/**
 * Company: Primary use case options
 */
export const COMPANY_USE_CASE_OPTIONS = [
  { value: 'development-keys', label: 'Development environment keys' },
  { value: 'production-credentials', label: 'Production credentials' },
  { value: 'team-collaboration', label: 'Team collaboration' },
  { value: 'compliance-audit', label: 'Compliance & audit requirements' },
  { value: 'multi-environment', label: 'Multi-environment management' },
  { value: 'cicd-integration', label: 'CI/CD integration' },
] as const;

/**
 * Company: Team size options
 */
export const TEAM_SIZE_OPTIONS = [
  { value: 'just-me', label: 'Just me' },
  { value: '2-5', label: '2-5' },
  { value: '6-10', label: '6-10' },
  { value: '11-25', label: '11-25' },
  { value: '26-50', label: '26-50' },
  { value: '51+', label: '51+' },
] as const;

/**
 * Company: User role options
 */
export const USER_ROLE_OPTIONS = [
  { value: 'developer', label: 'Developer' },
  { value: 'devops', label: 'DevOps Engineer' },
  { value: 'security', label: 'Security Engineer' },
  { value: 'manager', label: 'Engineering Manager' },
  { value: 'cto', label: 'CTO/Tech Lead' },
  { value: 'other', label: 'Other' },
] as const;
