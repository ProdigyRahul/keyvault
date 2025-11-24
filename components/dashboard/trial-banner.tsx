"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { X, Crown, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBilling } from "@/hooks/use-billing";

const TRIAL_BANNER_DISMISSED_KEY = "keyvault-trial-banner-dismissed";

export function TrialBanner() {
  const router = useRouter();
  const { data, isLoading } = useBilling();
  const [isDismissed, setIsDismissed] = useState(true); // Start dismissed to prevent flash

  // Check sessionStorage on mount
  useEffect(() => {
    const dismissed = sessionStorage.getItem(TRIAL_BANNER_DISMISSED_KEY);
    setIsDismissed(dismissed === "true");
  }, []);

  const handleDismiss = () => {
    sessionStorage.setItem(TRIAL_BANNER_DISMISSED_KEY, "true");
    setIsDismissed(true);
  };

  const handleUpgrade = () => {
    router.push("/dashboard/billing");
  };

  // Don't show if loading or dismissed
  if (isLoading || isDismissed) {
    return null;
  }

  // Check if trial has expired
  // User is on PRO_TRIAL plan but trial is no longer active
  const isTrialExpired =
    data?.plan === "PRO_TRIAL" && data?.trial && !data.trial.isActive;

  // Also show banner when trial is active but running low (7 days or less)
  const isTrialRunningLow =
    data?.trial?.isActive &&
    data.trial.daysRemaining !== undefined &&
    data.trial.daysRemaining <= 7 &&
    data.trial.daysRemaining > 0;

  if (!isTrialExpired && !isTrialRunningLow) {
    return null;
  }

  if (isTrialExpired) {
    return (
      <div className="bg-amber-500/10 border-b border-amber-500/20">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex size-8 items-center justify-center rounded-full bg-amber-500/20">
                <Crown className="size-4 text-amber-600" />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2">
                <span className="font-medium text-amber-900 dark:text-amber-200">
                  Your Pro trial has expired
                </span>
                <span className="text-sm text-amber-700 dark:text-amber-300">
                  Upgrade now to keep unlimited projects and secrets
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                onClick={handleUpgrade}
                size="sm"
                className="bg-amber-600 hover:bg-amber-700 text-white"
              >
                <Crown className="size-4 mr-2" />
                Upgrade Now
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDismiss}
                className="text-amber-700 hover:text-amber-900 hover:bg-amber-500/20"
                aria-label="Dismiss banner"
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Trial running low banner
  return (
    <div className="bg-blue-500/10 border-b border-blue-500/20">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex size-8 items-center justify-center rounded-full bg-blue-500/20">
              <Clock className="size-4 text-blue-600" />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2">
              <span className="font-medium text-blue-900 dark:text-blue-200">
                {data?.trial?.daysRemaining === 1
                  ? "1 day left"
                  : `${data?.trial?.daysRemaining} days left`}{" "}
                in your Pro trial
              </span>
              <span className="text-sm text-blue-700 dark:text-blue-300">
                Upgrade to keep your unlimited access
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              onClick={handleUpgrade}
              size="sm"
              variant="outline"
              className="border-blue-500 text-blue-700 hover:bg-blue-500/10"
            >
              <Crown className="size-4 mr-2" />
              Upgrade
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDismiss}
              className="text-blue-700 hover:text-blue-900 hover:bg-blue-500/20"
              aria-label="Dismiss banner"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
