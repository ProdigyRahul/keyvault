"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, Check, ExternalLink, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  PLANS,
  formatPrice,
  getPlanDisplayName,
  canUpgrade,
  TRIAL_PERIOD_DAYS,
  type PlanConfig,
} from "@/lib/billing/plans";
import type { PlanType } from "@/lib/generated/prisma";
import { Crown } from "lucide-react";

interface UsageData {
  plan: string;
  limits: {
    maxOrgs: number;
    maxProjects: number;
    maxSecrets: number;
    maxMembers: number;
    auditRetentionDays: number;
  };
  usage: {
    organizations: { current: number; max: number };
    projects: { current: number; max: number };
    secrets: { current: number; max: number };
  };
  subscription: {
    plan: string;
    seats: number;
    status: string | null;
    subscriptionStartedAt: string | null;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    hasTeamPlan: boolean;
  };
  trial: {
    isActive: boolean;
    daysRemaining: number;
    endsAt: string | null;
  };
  hasHadTrial: boolean;
}

export default function BillingPage() {
  const searchParams = useSearchParams();
  const [isLoading, setIsLoading] = useState(true);
  const [usageData, setUsageData] = useState<UsageData | null>(null);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">(
    "monthly"
  );
  const [isCheckingOut, setIsCheckingOut] = useState<string | null>(null);
  const [isOpeningPortal, setIsOpeningPortal] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // isSyncing is used to track sync state (consumed by setIsSyncing for loading control)
  void isSyncing; // Explicitly mark as intentionally available for future UI use

  const fetchUsage = async () => {
    try {
      const response = await fetch("/api/billing/usage");
      if (response.ok) {
        const data = await response.json();
        setUsageData(data);
      }
    } catch (error) {
      console.error("Failed to fetch usage:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // Sync subscription status from DodoPayments API
  // Useful for local dev (no webhooks) and as fallback
  const syncSubscription = async (showToast = true) => {
    setIsSyncing(true);
    try {
      const response = await fetch("/api/billing/sync", { method: "POST" });

      if (!response.ok) {
        if (showToast) {
          toast.error("Failed to sync subscription");
        }
        return false;
      }

      const data = await response.json();

      if (data.synced) {
        if (showToast) {
          toast.success("Welcome to your new plan!", {
            description: `Your subscription has been activated. Plan: ${data.plan}`,
          });
        }
        // Refresh usage data to reflect new plan
        await fetchUsage();
        return true;
      } else if (showToast) {
        toast.info(data.message || "No changes detected");
      }
      return false;
    } catch (error) {
      console.error("Failed to sync subscription:", error);
      if (showToast) {
        toast.error("Failed to sync subscription");
      }
      return false;
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    if (searchParams.get("success") === "true") {
      window.history.replaceState({}, "", "/dashboard/billing");
      // Sync subscription from DodoPayments API (works without webhooks)
      syncSubscription(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    fetchUsage();
  }, []);

  const handleCheckout = async (
    plan: PlanConfig,
    cycle: "monthly" | "yearly"
  ) => {
    const productSlug = plan.productSlugs[cycle];
    if (!productSlug) {
      toast.error("Checkout unavailable", {
        description: "This plan cannot be purchased.",
      });
      return;
    }
    setIsCheckingOut(plan.id);
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productSlug,
          billingCycle: cycle,
        }),
      });

      if (response.ok) {
        const { checkoutUrl } = await response.json();
        window.location.href = checkoutUrl;
      } else {
        const error = await response.json();
        toast.error("Checkout failed", {
          description: error.error || "Please try again later.",
        });
      }
    } catch {
      toast.error("Checkout failed", {
        description: "Please try again later.",
      });
    } finally {
      setIsCheckingOut(null);
    }
  };

  const handleOpenPortal = async () => {
    setIsOpeningPortal(true);
    try {
      const response = await fetch("/api/billing/portal");
      if (response.ok) {
        const { portalUrl } = await response.json();
        window.open(portalUrl, "_blank");
      } else {
        toast.error("Failed to open billing portal");
      }
    } catch {
      toast.error("Failed to open billing portal");
    } finally {
      setIsOpeningPortal(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const currentPlan = (usageData?.subscription.plan || "FREE") as PlanType;
  const currentPlanDisplay = getPlanDisplayName(currentPlan);
  const isOnTrial = usageData?.trial.isActive || false;
  const canAccessPortal =
    usageData?.subscription.status != null && currentPlan !== "FREE";

  const formatMax = (max: number | null | undefined) => {
    if (max == null || max === Infinity) return "∞";
    return max.toString();
  };

  return (
    <div className="flex flex-1 flex-col gap-8 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Billing</h1>
        <p className="text-muted-foreground text-sm">
          Manage your subscription and usage
        </p>
      </div>

      {/* Trial CTA for FREE users who haven't trialed */}
      {currentPlan === "FREE" && !usageData?.hasHadTrial && (
        <Card className="border-primary/50 bg-primary/5">
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <Crown className="h-5 w-5 text-primary" />
                  Try Pro Free for {TRIAL_PERIOD_DAYS} Days
                </h3>
                <p className="text-sm text-muted-foreground mt-1">
                  Unlimited projects, 3 team members, and priority support.
                  Your card will be charged $3/month after the trial unless you cancel.
                </p>
              </div>
              <Button
                onClick={() => {
                  const proPlan = PLANS.find((p) => p.id === "PRO");
                  if (proPlan) handleCheckout(proPlan, billingCycle);
                }}
                disabled={isCheckingOut === "PRO"}
              >
                {isCheckingOut === "PRO" ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Crown className="h-4 w-4 mr-2" />
                )}
                Start Free Trial
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Current Plan Overview */}
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            {/* Plan Info */}
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Current plan</p>
              <div className="flex items-center gap-3">
                <span className="text-2xl font-bold">{currentPlanDisplay}</span>
                {isOnTrial && (
                  <Badge variant="secondary" className="border-blue-500 text-blue-600">
                    Trial: {usageData?.trial.daysRemaining} days left
                  </Badge>
                )}
                {canAccessPortal &&
                  !isOnTrial &&
                  usageData?.subscription.cancelAtPeriodEnd && (
                    <Badge variant="destructive">Cancels soon</Badge>
                  )}
              </div>
              {isOnTrial && usageData?.trial.endsAt && (
                <p className="text-xs text-muted-foreground">
                  Your card will be charged on{" "}
                  {new Date(usageData.trial.endsAt).toLocaleDateString()}
                </p>
              )}
              {canAccessPortal &&
                !isOnTrial &&
                usageData?.subscription.currentPeriodEnd && (
                  <p className="text-xs text-muted-foreground">
                    {usageData.subscription.cancelAtPeriodEnd
                      ? "Ends"
                      : "Renews"}{" "}
                    {new Date(
                      usageData.subscription.currentPeriodEnd
                    ).toLocaleDateString()}
                  </p>
                )}
            </div>

            {/* Usage Stats - Compact inline */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <div>
                <span className="text-muted-foreground">Organizations: </span>
                <span className="font-medium">
                  {usageData?.usage.organizations.current}/
                  {formatMax(usageData?.usage.organizations.max)}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Projects: </span>
                <span className="font-medium">
                  {usageData?.usage.projects.current}/
                  {formatMax(usageData?.usage.projects.max)}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Secrets: </span>
                <span className="font-medium">
                  {usageData?.usage.secrets.current}/
                  {formatMax(usageData?.usage.secrets.max)}
                </span>
              </div>
            </div>

            {/* Manage Button */}
            {canAccessPortal && (
              <Button
                variant="outline"
                onClick={handleOpenPortal}
                disabled={isOpeningPortal}
                className="shrink-0"
              >
                {isOpeningPortal ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <ExternalLink className="h-4 w-4 mr-2" />
                )}
                Manage
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Plans Section */}
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Available Plans</h2>
            <p className="text-sm text-muted-foreground">
              Choose the plan that works for you
            </p>
          </div>
          <Tabs
            value={billingCycle}
            onValueChange={(v) => setBillingCycle(v as "monthly" | "yearly")}
          >
            <TabsList className="h-9">
              <TabsTrigger value="monthly" className="text-sm">
                Monthly
              </TabsTrigger>
              <TabsTrigger value="yearly" className="text-sm gap-1.5">
                Yearly
                <span className="text-xs text-primary font-medium">-35%</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Plans Grid - 2x2 on desktop, 1 col on mobile */}
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
          {PLANS.map((plan) => {
            const price =
              billingCycle === "monthly" ? plan.monthlyPrice : plan.yearlyPrice;
            const isCurrentPlan = currentPlan === plan.id;
            const isFree = plan.id === "FREE";
            const canUpgradeToThisPlan = !isCurrentPlan && canUpgrade(currentPlan, plan.id);
            const isCheckingThisPlan = isCheckingOut === plan.id;

            return (
              <div
                key={plan.id}
                className={`relative rounded-lg border p-5 transition-all ${
                  plan.popular
                    ? "border-primary bg-primary/2 shadow-sm"
                    : "border-border"
                } ${isCurrentPlan ? "ring-2 ring-primary/20" : ""}`}
              >
                {plan.popular && (
                  <Badge className="absolute -top-2.5 right-4 text-xs">
                    Popular
                  </Badge>
                )}

                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                  {/* Plan Details */}
                  <div className="flex-1 space-y-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold">{plan.name}</h3>
                        {isCurrentPlan && (
                          <Badge variant="secondary" className="text-xs">
                            Current
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        {plan.description}
                      </p>
                    </div>

                    {/* Price */}
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl font-bold">
                        {formatPrice(price)}
                      </span>
                      {!isFree && (
                        <span className="text-sm text-muted-foreground">
                          /{billingCycle === "monthly" ? "month" : "year"}
                        </span>
                      )}
                    </div>

                    {/* Key Features - Compact list */}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span>
                        {formatLimit(plan.limits.maxOrgs)} org
                        {plan.limits.maxOrgs !== 1 ? "s" : ""}
                      </span>
                      <span>
                        {formatLimit(plan.limits.maxProjects)} projects
                      </span>
                      <span>
                        {plan.limits.maxMembers === 1
                          ? "Solo"
                          : `${plan.limits.maxMembers} members`}
                      </span>
                    </div>
                  </div>

                  {/* Action Button */}
                  <div className="sm:w-28 shrink-0">
                    {isFree ? (
                      <Button variant="ghost" className="w-full" disabled>
                        {isCurrentPlan ? "Current" : "Free"}
                      </Button>
                    ) : canUpgradeToThisPlan ? (
                      <Button
                        variant={plan.popular ? "default" : "outline"}
                        className="w-full"
                        onClick={() => handleCheckout(plan, billingCycle)}
                        disabled={isCheckingThisPlan}
                      >
                        {isCheckingThisPlan ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            Upgrade
                            <ChevronRight className="h-4 w-4 ml-1" />
                          </>
                        )}
                      </Button>
                    ) : isCurrentPlan ? (
                      <Button variant="ghost" className="w-full" disabled>
                        Current
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Feature Comparison */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Compare all features</CardTitle>
          <CardDescription className="text-sm">
            See what&apos;s included in each plan
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile: Expandable per plan */}
          <div className="md:hidden divide-y">
            {PLANS.map((plan) => (
              <details key={plan.id} className="group">
                <summary className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/50">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{plan.name}</span>
                    {plan.id === currentPlan && (
                      <Badge variant="secondary" className="text-xs">
                        Current
                      </Badge>
                    )}
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-90" />
                </summary>
                <div className="px-4 pb-4 space-y-2 text-sm">
                  <FeatureItem
                    label="Organizations"
                    value={formatLimit(plan.limits.maxOrgs)}
                  />
                  <FeatureItem
                    label="Projects"
                    value={formatLimit(plan.limits.maxProjects)}
                  />
                  <FeatureItem
                    label="Secrets"
                    value={formatLimit(plan.limits.maxSecrets)}
                  />
                  <FeatureItem
                    label="Team Members"
                    value={
                      plan.limits.maxMembers === 1
                        ? "Solo"
                        : `Up to ${plan.limits.maxMembers}`
                    }
                  />
                  <FeatureItem
                    label="Audit Retention"
                    value={`${plan.limits.auditRetentionDays} days`}
                  />
                  <FeatureItem
                    label="Project Permissions"
                    checked={plan.limits.hasProjectPermissions}
                  />
                  <FeatureItem
                    label="Priority Support"
                    checked={plan.limits.hasPrioritySupport}
                  />
                </div>
              </details>
            ))}
          </div>

          {/* Desktop: Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="text-left py-3 px-4 font-medium text-muted-foreground w-48">
                    Feature
                  </th>
                  {PLANS.map((plan) => (
                    <th
                      key={plan.id}
                      className="text-center py-3 px-4 font-medium"
                    >
                      <div className="flex flex-col items-center gap-1">
                        <span>{plan.name}</span>
                        {plan.id === currentPlan && (
                          <Badge
                            variant="secondary"
                            className="text-xs font-normal"
                          >
                            Current
                          </Badge>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                <FeatureTableRow
                  label="Organizations"
                  values={PLANS.map((p) => formatLimit(p.limits.maxOrgs))}
                />
                <FeatureTableRow
                  label="Projects"
                  values={PLANS.map((p) => formatLimit(p.limits.maxProjects))}
                />
                <FeatureTableRow
                  label="Secrets"
                  values={PLANS.map((p) => formatLimit(p.limits.maxSecrets))}
                />
                <FeatureTableRow
                  label="Team Members"
                  values={PLANS.map((p) =>
                    p.limits.maxMembers === 1
                      ? "Solo"
                      : `Up to ${p.limits.maxMembers}`
                  )}
                />
                <FeatureTableRow
                  label="Audit Retention"
                  values={PLANS.map(
                    (p) => `${p.limits.auditRetentionDays} days`
                  )}
                />
                <FeatureTableRow
                  label="Project Permissions"
                  values={PLANS.map((p) => p.limits.hasProjectPermissions)}
                  isBoolean
                />
                <FeatureTableRow
                  label="Priority Support"
                  values={PLANS.map((p) => p.limits.hasPrioritySupport)}
                  isBoolean
                />
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Helper Components

function FeatureItem({
  label,
  value,
  checked,
}: {
  label: string;
  value?: string;
  checked?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-muted-foreground">{label}</span>
      {value !== undefined ? (
        <span className="font-medium">{value}</span>
      ) : checked !== undefined ? (
        checked ? (
          <Check className="h-4 w-4 text-primary" />
        ) : (
          <span className="text-muted-foreground">—</span>
        )
      ) : null}
    </div>
  );
}

function FeatureTableRow({
  label,
  values,
  isBoolean = false,
}: {
  label: string;
  values: (string | boolean)[];
  isBoolean?: boolean;
}) {
  return (
    <tr className="hover:bg-muted/30 transition-colors">
      <td className="py-3 px-4 text-muted-foreground">{label}</td>
      {values.map((value, i) => (
        <td key={i} className="py-3 px-4 text-center">
          {isBoolean ? (
            typeof value === "boolean" && value ? (
              <Check className="h-4 w-4 text-primary mx-auto" />
            ) : (
              <span className="text-muted-foreground/50">—</span>
            )
          ) : (
            <span>{value as string}</span>
          )}
        </td>
      ))}
    </tr>
  );
}

function formatLimit(value: number): string {
  if (value === Infinity) return "Unlimited";
  return value.toString();
}
