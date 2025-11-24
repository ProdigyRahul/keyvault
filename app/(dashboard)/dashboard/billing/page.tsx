"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import {
  Loader2,
  CreditCard,
  Check,
  Zap,
  Users,
  Building,
  ExternalLink,
  Crown,
  Sparkles,
  Calendar,
  CalendarClock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { PLANS, formatPrice, type PlanConfig } from "@/lib/billing/plans";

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
    startsAt: string | null;
    endsAt: string | null;
  };
}

export default function BillingPage() {
  const searchParams = useSearchParams();
  const [isLoading, setIsLoading] = useState(true);
  const [usageData, setUsageData] = useState<UsageData | null>(null);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [isCheckingOut, setIsCheckingOut] = useState<string | null>(null);
  const [isOpeningPortal, setIsOpeningPortal] = useState(false);

  // Fetch usage data function - extracted so it can be called on success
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

  // Show success toast and REFETCH data if redirected from successful checkout
  useEffect(() => {
    if (searchParams.get("success") === "true") {
      toast.success("Welcome to your new plan!", {
        description: "Your subscription has been activated.",
      });
      // Remove the query param
      window.history.replaceState({}, "", "/dashboard/billing");
      // CRITICAL: Refetch usage data to show updated plan status
      // The webhook may have already processed, so fetch fresh data
      fetchUsage();
    }
  }, [searchParams]);

  // Initial fetch on mount
  useEffect(() => {
    fetchUsage();
  }, []);

  const handleCheckout = async (plan: PlanConfig, cycle: "monthly" | "yearly") => {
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

  const currentPlan = usageData?.subscription.plan || "FREE";
  const isOnTrial = usageData?.trial.isActive || false;
  const hasActiveSubscription =
    usageData?.subscription.status === "ACTIVE" && currentPlan !== "FREE";

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div>
          <h1 className="text-3xl font-bold">Billing & Plans</h1>
          <p className="text-muted-foreground mt-1">
            Manage your subscription and view usage
          </p>
        </div>
        {hasActiveSubscription && (
          <Button
            variant="outline"
            onClick={handleOpenPortal}
            disabled={isOpeningPortal}
          >
            {isOpeningPortal ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <ExternalLink className="h-4 w-4 mr-2" />
            )}
            Manage Subscription
          </Button>
        )}
      </div>

      {/* Trial Banner */}
      {isOnTrial && (
        <Alert className="bg-gradient-to-r from-purple-500/10 to-pink-500/10 border-purple-500/20">
          <Sparkles className="h-4 w-4 text-purple-500" />
          <AlertTitle>Pro Trial Active</AlertTitle>
          <AlertDescription>
            You have {usageData?.trial.daysRemaining} days left in your free trial.
            Upgrade now to keep all your Pro features!
          </AlertDescription>
        </Alert>
      )}

      {/* Current Plan & Billing Period */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="md:col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Current Plan</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Crown className="h-5 w-5 text-primary" />
              <span className="text-2xl font-bold">{currentPlan}</span>
            </div>
            {usageData?.subscription.status && (
              <Badge variant="secondary" className="mt-2">
                {usageData.subscription.status}
              </Badge>
            )}
            {usageData?.subscription.cancelAtPeriodEnd && (
              <Badge variant="destructive" className="mt-2 ml-2">
                Cancels at period end
              </Badge>
            )}
          </CardContent>
        </Card>

        {/* Billing Period Card */}
        {hasActiveSubscription && (
          <Card className="md:col-span-1">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <CalendarClock className="h-4 w-4" />
                Billing Period
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {usageData?.subscription.currentPeriodStart && (
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-3 w-3 text-muted-foreground" />
                  <span className="text-muted-foreground">From:</span>
                  <span className="font-medium">
                    {new Date(usageData.subscription.currentPeriodStart).toLocaleDateString()}
                  </span>
                </div>
              )}
              {usageData?.subscription.currentPeriodEnd && (
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-3 w-3 text-muted-foreground" />
                  <span className="text-muted-foreground">
                    {usageData.subscription.cancelAtPeriodEnd ? "Ends:" : "Renews:"}
                  </span>
                  <span className="font-medium">
                    {new Date(usageData.subscription.currentPeriodEnd).toLocaleDateString()}
                  </span>
                </div>
              )}
              {!usageData?.subscription.currentPeriodStart && !usageData?.subscription.currentPeriodEnd && (
                <p className="text-sm text-muted-foreground">
                  Period info will appear after renewal
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Trial Period Card (when on trial) */}
        {isOnTrial && (
          <Card className="md:col-span-1 border-purple-500/20 bg-gradient-to-br from-purple-500/5 to-pink-500/5">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-purple-500" />
                Trial Period
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {usageData?.trial.startsAt && (
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-3 w-3 text-muted-foreground" />
                  <span className="text-muted-foreground">Started:</span>
                  <span className="font-medium">
                    {new Date(usageData.trial.startsAt).toLocaleDateString()}
                  </span>
                </div>
              )}
              {usageData?.trial.endsAt && (
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-3 w-3 text-muted-foreground" />
                  <span className="text-muted-foreground">Ends:</span>
                  <span className="font-medium">
                    {new Date(usageData.trial.endsAt).toLocaleDateString()}
                  </span>
                </div>
              )}
              <Badge variant="outline" className="mt-2 bg-purple-500/10 text-purple-700 border-purple-500/20">
                {usageData?.trial.daysRemaining} days left
              </Badge>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Organizations</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {usageData?.usage.organizations.current} /{" "}
              {usageData?.usage.organizations.max == null
                ? "∞"
                : usageData?.usage.organizations.max}
            </div>
            <Progress
              value={
                usageData?.usage.organizations.max == null
                  ? 0
                  : ((usageData?.usage.organizations.current || 0) /
                      (usageData?.usage.organizations.max || 1)) *
                    100
              }
              className="mt-2 h-2"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Projects</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {usageData?.usage.projects.current} /{" "}
              {usageData?.usage.projects.max == null
                ? "∞"
                : usageData?.usage.projects.max}
            </div>
            <Progress
              value={
                usageData?.usage.projects.max == null
                  ? 0
                  : ((usageData?.usage.projects.current || 0) /
                      (usageData?.usage.projects.max || 1)) *
                    100
              }
              className="mt-2 h-2"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Secrets</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {usageData?.usage.secrets.current} /{" "}
              {usageData?.usage.secrets.max == null
                ? "∞"
                : usageData?.usage.secrets.max}
            </div>
            <Progress
              value={
                usageData?.usage.secrets.max == null
                  ? 0
                  : ((usageData?.usage.secrets.current || 0) /
                      (usageData?.usage.secrets.max || 1)) *
                    100
              }
              className="mt-2 h-2"
            />
          </CardContent>
        </Card>
      </div>

      {/* Billing Cycle Toggle */}
      <div className="flex justify-center">
        <Tabs
          value={billingCycle}
          onValueChange={(v) => setBillingCycle(v as "monthly" | "yearly")}
        >
          <TabsList>
            <TabsTrigger value="monthly">Monthly</TabsTrigger>
            <TabsTrigger value="yearly">
              Yearly
              <Badge variant="secondary" className="ml-2 text-xs">
                Save up to 35%
              </Badge>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Pricing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {PLANS.map((plan) => (
          <PricingCard
            key={plan.id}
            plan={plan}
            billingCycle={billingCycle}
            currentPlan={currentPlan}
            isCheckingOut={isCheckingOut === plan.id}
            onCheckout={() => handleCheckout(plan, billingCycle)}
          />
        ))}
      </div>

      {/* Feature Comparison */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Feature Comparison</CardTitle>
          <CardDescription>
            See what&apos;s included in each plan
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3 px-4">Feature</th>
                  {PLANS.map((plan) => (
                    <th key={plan.id} className="text-center py-3 px-4">
                      {plan.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b">
                  <td className="py-3 px-4">Organizations</td>
                  {PLANS.map((plan) => (
                    <td key={plan.id} className="text-center py-3 px-4">
                      {plan.limits.maxOrgs === Infinity ? "Unlimited" : plan.limits.maxOrgs}
                    </td>
                  ))}
                </tr>
                <tr className="border-b">
                  <td className="py-3 px-4">Projects</td>
                  {PLANS.map((plan) => (
                    <td key={plan.id} className="text-center py-3 px-4">
                      {plan.limits.maxProjects === Infinity ? "Unlimited" : plan.limits.maxProjects}
                    </td>
                  ))}
                </tr>
                <tr className="border-b">
                  <td className="py-3 px-4">Secrets</td>
                  {PLANS.map((plan) => (
                    <td key={plan.id} className="text-center py-3 px-4">
                      {plan.limits.maxSecrets === Infinity ? "Unlimited" : plan.limits.maxSecrets}
                    </td>
                  ))}
                </tr>
                <tr className="border-b">
                  <td className="py-3 px-4">Team Members</td>
                  {PLANS.map((plan) => (
                    <td key={plan.id} className="text-center py-3 px-4">
                      {plan.limits.maxMembers === Infinity
                        ? "Unlimited"
                        : plan.limits.maxMembers === 1
                        ? "Solo"
                        : `Up to ${plan.limits.maxMembers}`}
                    </td>
                  ))}
                </tr>
                <tr className="border-b">
                  <td className="py-3 px-4">Audit Log Retention</td>
                  {PLANS.map((plan) => (
                    <td key={plan.id} className="text-center py-3 px-4">
                      {plan.limits.auditRetentionDays === Infinity
                        ? "Unlimited"
                        : `${plan.limits.auditRetentionDays} days`}
                    </td>
                  ))}
                </tr>
                <tr className="border-b">
                  <td className="py-3 px-4">Project Permissions</td>
                  {PLANS.map((plan) => (
                    <td key={plan.id} className="text-center py-3 px-4">
                      {plan.limits.hasProjectPermissions ? (
                        <Check className="h-4 w-4 mx-auto text-green-500" />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr className="border-b">
                  <td className="py-3 px-4">Priority Support</td>
                  {PLANS.map((plan) => (
                    <td key={plan.id} className="text-center py-3 px-4">
                      {plan.limits.hasPrioritySupport ? (
                        <Check className="h-4 w-4 mx-auto text-green-500" />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function PricingCard({
  plan,
  billingCycle,
  currentPlan,
  isCheckingOut,
  onCheckout,
}: {
  plan: PlanConfig;
  billingCycle: "monthly" | "yearly";
  currentPlan: string;
  isCheckingOut: boolean;
  onCheckout: () => void;
}) {
  const price = billingCycle === "monthly" ? plan.monthlyPrice : plan.yearlyPrice;
  const isCurrentPlan = currentPlan === plan.id;
  const isFree = plan.id === "FREE";
  const canUpgrade = !isCurrentPlan && !isFree;

  const getPlanIcon = () => {
    switch (plan.id) {
      case "FREE":
        return <Zap className="h-5 w-5" />;
      case "PRO":
        return <CreditCard className="h-5 w-5" />;
      case "TEAM":
        return <Users className="h-5 w-5" />;
      case "TEAM_PLUS":
        return <Building className="h-5 w-5" />;
      default:
        return <Zap className="h-5 w-5" />;
    }
  };

  return (
    <Card
      className={`relative ${plan.popular ? "border-primary shadow-lg" : ""} ${
        isCurrentPlan ? "ring-2 ring-primary" : ""
      }`}
    >
      {plan.popular && (
        <Badge className="absolute -top-3 left-1/2 -translate-x-1/2">
          Most Popular
        </Badge>
      )}
      {isCurrentPlan && (
        <Badge variant="secondary" className="absolute -top-3 right-4">
          Current Plan
        </Badge>
      )}
      <CardHeader>
        <div className="flex items-center gap-2">
          {getPlanIcon()}
          <CardTitle>{plan.name}</CardTitle>
        </div>
        <CardDescription>{plan.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <span className="text-4xl font-bold">{formatPrice(price)}</span>
          {!isFree && (
            <span className="text-muted-foreground">
              /{billingCycle === "monthly" ? "mo" : "yr"}
            </span>
          )}
        </div>
        <ul className="space-y-2 text-sm">
          <li className="flex items-center gap-2">
            <Check className="h-4 w-4 text-green-500" />
            {plan.limits.maxOrgs === Infinity
              ? "Unlimited organizations"
              : `${plan.limits.maxOrgs} organization${plan.limits.maxOrgs > 1 ? "s" : ""}`}
          </li>
          <li className="flex items-center gap-2">
            <Check className="h-4 w-4 text-green-500" />
            {plan.limits.maxProjects === Infinity
              ? "Unlimited projects"
              : `${plan.limits.maxProjects} projects`}
          </li>
          <li className="flex items-center gap-2">
            <Check className="h-4 w-4 text-green-500" />
            {plan.limits.maxSecrets === Infinity
              ? "Unlimited secrets"
              : `${plan.limits.maxSecrets} secrets`}
          </li>
          <li className="flex items-center gap-2">
            <Check className="h-4 w-4 text-green-500" />
            {plan.limits.maxMembers === 1
              ? "Solo use"
              : plan.limits.maxMembers === Infinity
              ? "Unlimited team members"
              : `Up to ${plan.limits.maxMembers} team members`}
          </li>
        </ul>
      </CardContent>
      <CardFooter>
        {isFree ? (
          <Button variant="outline" className="w-full" disabled>
            {isCurrentPlan ? "Current Plan" : "Free Forever"}
          </Button>
        ) : canUpgrade ? (
          <Button
            className="w-full"
            onClick={onCheckout}
            disabled={isCheckingOut}
          >
            {isCheckingOut ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : null}
            {isCheckingOut ? "Processing..." : "Upgrade"}
          </Button>
        ) : (
          <Button variant="outline" className="w-full" disabled>
            Current Plan
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
