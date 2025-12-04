"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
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
    // Defer state update to avoid setState during render cascade
    const frame = requestAnimationFrame(() => {
      setIsDismissed(dismissed === "true");
    });
    return () => cancelAnimationFrame(frame);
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

  // Critical banner (1 day or less) - always shown, non-dismissible
  if (isCritical) {
    return (
      <div className="bg-red-500/10 border-b border-red-500/20 px-4 py-2">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-red-700 dark:text-red-300">
            <span className="font-medium">Your trial ends today!</span>
            <span className="mx-1.5">·</span>
            Your card will be charged $3 tomorrow unless you cancel
          </p>
          <Button
            onClick={handleManage}
            size="sm"
            className="shrink-0 bg-red-600 hover:bg-red-700 text-white h-7 px-3 text-xs"
          >
            Manage
          </Button>
        </div>
      </div>
    );
  }

  // Urgent banner (3 days or less) - dismissible
  if (isUrgent && !isDismissed) {
    return (
      <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-amber-700 dark:text-amber-300">
            <span className="font-medium">
              {trialDaysRemaining === 1 ? "1 day left" : `${trialDaysRemaining} days left`} in your Pro trial
            </span>
            {chargeDate && (
              <>
                <span className="mx-1.5">·</span>
                Your card will be charged $3 on {chargeDate}
              </>
            )}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              onClick={handleManage}
              size="sm"
              variant="outline"
              className="h-7 px-3 text-xs border-amber-500 text-amber-700 hover:bg-amber-500/10"
            >
              Manage
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDismiss}
              className="h-7 w-7 p-0 text-amber-700 hover:text-amber-900 hover:bg-amber-500/20"
              aria-label="Dismiss banner"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Informational banner (more than 3 days) - dismissible
  if (!isDismissed) {
    return (
      <div className="bg-blue-500/10 border-b border-blue-500/20 px-4 py-2">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-blue-700 dark:text-blue-300">
            <span className="font-medium">Pro Trial Active</span>
            <span className="mx-1.5">·</span>
            {trialDaysRemaining} days remaining. Full access to all Pro features.
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleDismiss}
            className="h-7 w-7 p-0 shrink-0 text-blue-700 hover:text-blue-900 hover:bg-blue-500/20"
            aria-label="Dismiss banner"
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>
    );
  }

  return null;
}
