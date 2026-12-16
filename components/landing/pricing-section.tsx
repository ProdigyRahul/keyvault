"use client";

import { useState } from "react";
import Link from "next/link";
import NumberFlow from "@number-flow/react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PLANS,
  TRIAL_PERIOD_DAYS,
  type PlanConfig,
  type PlanLimits,
} from "@/lib/billing/plans";
import { cn } from "@/lib/utils";
import { ContactDialog } from "./contact-dialog";
import { SectionHeading } from "./section-heading";

const PERIODS = [
  { yearly: false, label: "Monthly" },
  { yearly: true, label: "Yearly" },
];

const MAX_YEARLY_SAVING = Math.max(
  ...PLANS.filter((plan) => plan.monthlyPrice > 0).map((plan) =>
    Math.round((1 - plan.yearlyPrice / (plan.monthlyPrice * 12)) * 100)
  )
);

function count(value: number, noun: string) {
  if (value === Infinity) return `Unlimited ${noun}s`;
  return `${value} ${noun}${value === 1 ? "" : "s"}`;
}

function planFeatures(limits: PlanLimits) {
  return [
    limits.maxMembers === 1 ? "Just you" : `Up to ${limits.maxMembers} people`,
    count(limits.maxOrgs, "organization"),
    count(limits.maxProjects, "project"),
    count(limits.maxSecrets, "secret"),
    `${limits.auditRetentionDays}-day audit log`,
    limits.hasEnvironmentPermissions && "Per-environment access",
    limits.hasPrioritySupport && "Priority support",
  ].filter((feature): feature is string => Boolean(feature));
}

// Checkout only gives Pro a trial (app/api/billing/checkout/route.ts), so the
// other paid plans must not promise one.
function ctaLabel(plan: PlanConfig) {
  if (plan.monthlyPrice === 0) return "Start free";
  if (plan.id === "PRO") return "Try Pro free";
  return `Choose ${plan.name}`;
}

export function PricingSection() {
  const [yearly, setYearly] = useState(false);

  return (
    <section id="pricing" className="scroll-mt-20 px-3 pt-28 md:px-6 md:pt-40">
      <div className="mx-auto max-w-[1280px]">
        <SectionHeading
          title="Free for you. $9 for a team of ten."
          description={`Flat prices, not per seat. Try Pro free for ${TRIAL_PERIOD_DAYS} days.`}
        />

        <div className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-2 px-1 md:mt-14 md:px-0">
          <div
            role="group"
            aria-label="Billing period"
            className="flex rounded-[10px] bg-muted p-1"
          >
            {PERIODS.map((period) => (
              <button
                key={period.label}
                type="button"
                aria-pressed={yearly === period.yearly}
                onClick={() => setYearly(period.yearly)}
                className={cn(
                  "h-9 rounded-md px-4 text-[15px] font-medium transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  yearly === period.yearly
                    ? "bg-background shadow-xs"
                    : "text-foreground/75 hover:text-foreground"
                )}
              >
                {period.label}
              </button>
            ))}
          </div>
          <p className="text-[15px] text-muted-foreground">
            Save up to {MAX_YEARLY_SAVING}% yearly
          </p>
        </div>

        <div className="mt-5 grid overflow-hidden rounded-2xl border border-border bg-border gap-px sm:grid-cols-2 md:rounded-3xl lg:grid-cols-4">
          {PLANS.map((plan) => {
            const free = plan.monthlyPrice === 0;
            const price = yearly ? plan.yearlyPrice : plan.monthlyPrice;
            return (
              <div
                key={plan.id}
                className={cn(
                  "flex flex-col p-6 md:p-8",
                  plan.popular ? "bg-vault text-vault-ink" : "bg-card"
                )}
              >
                <h3 className="text-[17px] font-semibold">{plan.name}</h3>
                <p className="mt-4 flex items-baseline gap-1.5">
                  <span className="font-display text-5xl font-medium tracking-[-0.03em] tabular-nums">
                    $<NumberFlow value={price / 100} />
                  </span>
                  {!free && (
                    <span
                      className={cn(
                        "text-[15px]",
                        !plan.popular && "text-muted-foreground"
                      )}
                    >
                      a {yearly ? "year" : "month"}
                    </span>
                  )}
                </p>
                <ul className="mt-7 mb-8 space-y-2.5 text-[15px]">
                  {planFeatures(plan.limits).map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5">
                      <Check
                        aria-hidden
                        className={cn(
                          "mt-1 size-4 shrink-0",
                          !plan.popular && "text-vault"
                        )}
                      />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Button
                  asChild
                  size="xl"
                  variant={plan.popular ? "default" : "outline"}
                  className={cn(
                    "mt-auto w-full",
                    plan.popular &&
                      "bg-vault-ink text-white hover:bg-vault-ink/85"
                  )}
                >
                  <Link
                    href={
                      "/sign-up"
                    }
                  >
                    {ctaLabel(plan)}
                  </Link>
                </Button>
              </div>
            );
          })}
        </div>

        <p className="mt-6 px-1 text-base text-muted-foreground md:px-0">
          The Pro trial asks for a card. The Free plan never does. More than 25
          people?{" "}
          <ContactDialog className="rounded-sm font-medium text-foreground underline decoration-vault decoration-2 underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
            Talk to us
          </ContactDialog>
        </p>
      </div>
    </section>
  );
}
