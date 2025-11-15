/**
 * Onboarding Layout
 * Centered layout with KeyVault logo, progress indicator, and onboarding content
 */

import { OnboardingProgress } from '@/components/onboarding/onboarding-progress';
import { ThemeToggle } from '@/components/theme-toggle';

export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4">
      {/* Theme Toggle */}
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-2xl">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center mb-4">
            <svg
              className="h-10 w-10"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect
                x="3"
                y="11"
                width="18"
                height="11"
                rx="2"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M7 11V7C7 4.79086 8.79086 3 11 3H13C15.2091 3 17 4.79086 17 7V11"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="16" r="1" fill="currentColor" />
            </svg>
            <span className="ml-2 text-2xl font-bold">KeyVault</span>
          </div>
          <h1 className="text-3xl font-bold">Welcome to KeyVault</h1>
          <p className="text-muted-foreground mt-2">
            Let&apos;s get you set up in just a few steps
          </p>
        </div>

        {/* Progress Indicator */}
        <OnboardingProgress />

        {/* Onboarding Content */}
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}
