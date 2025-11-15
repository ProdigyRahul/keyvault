/**
 * Onboarding Progress Indicator
 * Shows user which step they're on (1 of 4, 2 of 4, 3 of 4, 4 of 4)
 */

'use client';

import { usePathname } from 'next/navigation';

const steps = [
  { number: 1, title: 'About You', path: '/onboarding/user-type' },
  { number: 2, title: 'Profile', path: '/onboarding/profile' },
  { number: 3, title: 'Master Password', path: '/onboarding/master-password' },
  { number: 4, title: 'Recovery Key', path: '/onboarding/recovery-key' },
];

export function OnboardingProgress() {
  const pathname = usePathname();

  // Determine current step based on pathname
  const currentStepIndex = steps.findIndex(step => pathname.includes(step.path));
  const currentStep = currentStepIndex >= 0 ? currentStepIndex + 1 : 1;

  return (
    <div className="w-full">
      {/* Progress bar */}
      <div className="relative mb-8">
        <div className="absolute top-4 left-0 w-full h-0.5 bg-muted" />
        <div
          className="absolute top-4 left-0 h-0.5 bg-primary transition-all duration-300"
          style={{ width: `${((currentStep - 1) / (steps.length - 1)) * 100}%` }}
        />

        {/* Step indicators */}
        <div className="relative flex justify-between">
          {steps.map((step) => {
            const isCompleted = step.number < currentStep;
            const isCurrent = step.number === currentStep;
            const isUpcoming = step.number > currentStep;

            return (
              <div key={step.number} className="flex flex-col items-center">
                {/* Circle */}
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                    isCompleted
                      ? 'bg-primary text-primary-foreground'
                      : isCurrent
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {step.number}
                </div>

                {/* Label */}
                <span
                  className={`mt-2 text-xs font-medium ${
                    isCurrent ? 'text-foreground' : 'text-muted-foreground'
                  }`}
                >
                  {step.title}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Step counter */}
      <p className="text-center text-sm text-muted-foreground">
        Step {currentStep} of {steps.length}
      </p>
    </div>
  );
}
