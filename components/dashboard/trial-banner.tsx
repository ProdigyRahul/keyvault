"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { X, Crown, Clock, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBilling } from "@/hooks/use-billing";

const TRIAL_BANNER_DISMISSED_KEY = "keyvault-trial-banner-dismissed";

/**
 * Trial banner component for DodoPayments native trials.
 *
 * With DodoPayments:
 * - Card is required upfront at checkout
 * - Trial users are PRO with trialEndsAt set
 * - When trial ends, card is automatically charged
 * - If payment fails, subscription expires via webhook
 */
export function TrialBanner() {
  const router = useRouter();
  const { isOnTrial, trialDaysRemaining, trialEndsAt, isLoading } = useBilling();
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

  const handleManage = () => {
    router.push("/dashboard/billing");
  };

  // Don't show if loading, not on trial, or dismissed
  if (isLoading || !isOnTrial) {
    return null;
  }

  // Determine urgency level
  const isCritical = trialDaysRemaining <= 1;
  const isUrgent = trialDaysRemaining <= 3;

  // Format charge date
  const chargeDate = trialEndsAt
    ? new Date(trialEndsAt).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })
    : null;

  // Critical banner (1 day or less) - non-dismissible
  if (isCritical && !isDismissed) {
    return (
      <div className="bg-red-500/10 border-b border-red-500/20">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex size-8 items-center justify-center rounded-full bg-red-500/20">
                <AlertTriangle className="size-4 text-red-600" />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2">
                <span className="font-medium text-red-900 dark:text-red-200">
                  Your trial ends today!
                </span>
                <span className="text-sm text-red-700 dark:text-red-300">
                  Your card will be charged $3 tomorrow unless you cancel
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                onClick={handleManage}
                size="sm"
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                Manage
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Urgent banner (3 days or less) - dismissible
  if (isUrgent && !isDismissed) {
    return (
      <div className="bg-amber-500/10 border-b border-amber-500/20">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex size-8 items-center justify-center rounded-full bg-amber-500/20">
                <Clock className="size-4 text-amber-600" />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2">
                <span className="font-medium text-amber-900 dark:text-amber-200">
                  {trialDaysRemaining === 1
                    ? "1 day left"
                    : `${trialDaysRemaining} days left`}{" "}
                  in your Pro trial
                </span>
                <span className="text-sm text-amber-700 dark:text-amber-300">
                  {chargeDate && `Your card will be charged $3 on ${chargeDate}`}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                onClick={handleManage}
                size="sm"
                variant="outline"
                className="border-amber-500 text-amber-700 hover:bg-amber-500/10"
              >
                Manage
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

  // Informational banner (more than 3 days) - dismissible
  if (!isDismissed) {
    return (
      <div className="bg-blue-500/10 border-b border-blue-500/20">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex size-8 items-center justify-center rounded-full bg-blue-500/20">
                <Crown className="size-4 text-blue-600" />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2">
                <span className="font-medium text-blue-900 dark:text-blue-200">
                  Pro Trial Active
                </span>
                <span className="text-sm text-blue-700 dark:text-blue-300">
                  {trialDaysRemaining} days remaining. Full access to all Pro features.
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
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

  return null;
}
