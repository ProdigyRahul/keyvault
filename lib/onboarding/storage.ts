/**
 * Onboarding SessionStorage Utilities
 * User-specific storage to prevent cross-account pollution
 */

export interface Step1Data {
  userType: 'solo' | 'company';
}

export interface Step2Data {
  // Solo developer fields
  primaryGoal?: string;
  apiKeyCount?: string;
  interestedIntegrations?: string[];

  // Company fields
  companyName?: string;
  teamSizeRange?: string;
  userRole?: string;
  primaryUseCase?: string;
}

/**
 * Save onboarding step data to sessionStorage
 * Data is user-specific to prevent cross-account pollution
 */
export function saveOnboardingData<T>(userId: string, step: number, data: T): void {
  if (typeof window === 'undefined') return; // SSR guard

  try {
    const key = `onboarding-${userId}-step${step}`;
    sessionStorage.setItem(key, JSON.stringify(data));
  } catch (error) {
    console.error(`Failed to save onboarding step ${step} data:`, error);
  }
}

/**
 * Load onboarding step data from sessionStorage
 * Returns null if data doesn't exist or user mismatch
 */
export function loadOnboardingData<T>(userId: string, step: number): T | null {
  if (typeof window === 'undefined') return null; // SSR guard

  try {
    const key = `onboarding-${userId}-step${step}`;
    const data = sessionStorage.getItem(key);
    return data ? JSON.parse(data) : null;
  } catch (error) {
    console.error(`Failed to load onboarding step ${step} data:`, error);
    return null;
  }
}

/**
 * Clear all onboarding data for a specific user
 * Called on onboarding completion or logout
 */
export function clearAllOnboardingData(userId: string): void {
  if (typeof window === 'undefined') return; // SSR guard

  try {
    const keys = Object.keys(sessionStorage);
    const prefix = `onboarding-${userId}`;

    keys.forEach((key) => {
      if (key.startsWith(prefix)) {
        sessionStorage.removeItem(key);
      }
    });
  } catch (error) {
    console.error('Failed to clear onboarding data:', error);
  }
}

/**
 * Clear onboarding data for all users (use with caution!)
 * Useful for logout cleanup when userId might not be available
 */
export function clearAllOnboardingDataGlobal(): void {
  if (typeof window === 'undefined') return; // SSR guard

  try {
    const keys = Object.keys(sessionStorage);

    keys.forEach((key) => {
      if (key.startsWith('onboarding-')) {
        sessionStorage.removeItem(key);
      }
    });
  } catch (error) {
    console.error('Failed to clear global onboarding data:', error);
  }
}
