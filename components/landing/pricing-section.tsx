"use client";

import { useState, useRef } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { VerticalCutReveal } from "@/components/ui/vertical-cut-reveal";
import { cn } from "@/lib/utils";
import NumberFlow from "@number-flow/react";
import { PLANS, TRIAL_PERIOD_DAYS } from "@/lib/billing/plans";
import { ContactDialog } from "./contact-dialog";

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: "easeOut" as const },
  },
};

const revealVariants = {
  visible: (i: number) => ({
    y: 0,
    opacity: 1,
    filter: "blur(0px)",
    transition: {
      delay: i * 0.15,
      duration: 0.5,
    },
  }),
  hidden: {
    filter: "blur(10px)",
    y: -20,
    opacity: 0,
  },
};

function formatLimit(value: number): string {
  if (value === Infinity) return "Unlimited";
  return value.toString();
}

function PricingSwitch({
  onSwitch,
  className,
}: {
  onSwitch: (value: string) => void;
  className?: string;
}) {
  const [selected, setSelected] = useState("0");

  const handleSwitch = (value: string) => {
    setSelected(value);
    onSwitch(value);
  };

  return (
    <div className={cn("flex justify-center", className)}>
      <div className="relative z-10 mx-auto flex w-fit rounded-xl bg-muted/50 border border-border p-1">
        <button
          onClick={() => handleSwitch("0")}
          className={cn(
            "relative z-10 w-fit cursor-pointer h-11 rounded-lg sm:px-6 px-4 sm:py-2 py-1 font-medium transition-colors sm:text-base text-sm",
            selected === "0"
              ? "text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {selected === "0" && (
            <motion.span
              layoutId="pricing-switch"
              className="absolute inset-0 rounded-lg border-2 border-primary shadow-lg shadow-primary/25 bg-primary"
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
            />
          )}
          <span className="relative">Monthly</span>
        </button>

        <button
          onClick={() => handleSwitch("1")}
          className={cn(
            "relative z-10 w-fit cursor-pointer h-11 shrink-0 rounded-lg sm:px-6 px-4 sm:py-2 py-1 font-medium transition-colors sm:text-base text-sm",
            selected === "1"
              ? "text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {selected === "1" && (
            <motion.span
              layoutId="pricing-switch"
              className="absolute inset-0 rounded-lg border-2 border-primary shadow-lg shadow-primary/25 bg-primary"
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
            />
          )}
          <span className="relative flex items-center gap-2">
            Yearly
            <span className="rounded-full bg-primary-foreground/20 px-2 py-0.5 text-xs font-medium">
              -35%
            </span>
          </span>
        </button>
      </div>
    </div>
  );
}

export function PricingSection() {
  const [isYearly, setIsYearly] = useState(false);
  const pricingRef = useRef<HTMLDivElement>(null);

  const togglePricingPeriod = (value: string) =>
    setIsYearly(Number.parseInt(value) === 1);

  return (
    <section id="pricing" className="py-24 md:py-32 relative overflow-hidden" ref={pricingRef}>
      {/* Background */}
      <div className="absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-linear-to-b from-transparent via-primary/2 to-transparent" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/10 rounded-full blur-[150px] opacity-50" />
      </div>

      <div className="container mx-auto px-4 md:px-6">
        {/* Header with animated text */}
        <article className="text-center mb-12 space-y-6 max-w-3xl mx-auto">
          {/* Badge */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-sm font-medium text-primary">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              Pricing
            </span>
          </motion.div>

          {/* Animated heading */}
          <h2 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-serif font-semibold tracking-tight">
            <VerticalCutReveal
              splitBy="words"
              staggerDuration={0.08}
              staggerFrom="first"
              reverse={true}
              containerClassName="justify-center"
              wordLevelClassName="pb-2"
              transition={{
                type: "spring",
                stiffness: 250,
                damping: 40,
                delay: 0.2,
              }}
            >
              Simple, transparent pricing
            </VerticalCutReveal>
          </h2>

          {/* Description */}
          <motion.p
            custom={0}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={revealVariants}
            className="text-base md:text-lg text-muted-foreground max-w-xl mx-auto"
          >
            Start free, upgrade when you need more. All paid plans include a{" "}
            {TRIAL_PERIOD_DAYS}-day free trial.
          </motion.p>

          {/* Pricing Switch */}
          <motion.div
            custom={1}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={revealVariants}
          >
            <PricingSwitch onSwitch={togglePricingPeriod} />
          </motion.div>
        </article>

        {/* Pricing Cards */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-100px" }}
          className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          {PLANS.map((plan) => {
            const price = isYearly ? plan.yearlyPrice : plan.monthlyPrice;
            const isFree = plan.id === "FREE";
            const isPopular = plan.popular;

            return (
              <motion.div key={plan.id} variants={itemVariants}>
                <Card
                  className={cn(
                    "relative h-full flex flex-col transition-all duration-300",
                    isPopular
                      ? "ring-2 ring-primary bg-primary/5 shadow-xl shadow-primary/10"
                      : "border-border/50 bg-card/50 backdrop-blur-sm hover:border-primary/30"
                  )}
                >
                  {/* Popular Badge */}
                  {isPopular && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <Badge className="px-3 py-1 shadow-lg bg-primary text-primary-foreground">
                        Popular
                      </Badge>
                    </div>
                  )}

                  <CardHeader className="text-left pb-4">
                    <h3 className="text-xl font-semibold mb-1">{plan.name}</h3>
                    <p className="text-sm text-muted-foreground line-clamp-2">
                      {plan.description}
                    </p>

                    <div className="flex items-baseline pt-4">
                      <span className="text-3xl font-bold">
                        {isFree ? (
                          "Free"
                        ) : (
                          <>
                            $
                            <NumberFlow
                              value={price / 100}
                              format={{
                                style: "decimal",
                                maximumFractionDigits: 0,
                              }}
                              className="text-3xl font-bold"
                            />
                          </>
                        )}
                      </span>
                      {!isFree && (
                        <span className="text-muted-foreground ml-1 text-sm">
                          /{isYearly ? "year" : "month"}
                        </span>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="flex-1 flex flex-col pt-0">
                    {/* CTA Button */}
                    <Button
                      variant={isPopular ? "default" : "outline"}
                      className={cn(
                        "w-full mb-6 h-11",
                        isPopular && "shadow-lg shadow-primary/25"
                      )}
                      asChild
                    >
                      <Link
                        href={
                          isFree
                            ? "/sign-up"
                            : "/sign-up?plan=" + plan.id.toLowerCase()
                        }
                      >
                        {isFree
                          ? "Get Started"
                          : `Start ${TRIAL_PERIOD_DAYS}-Day Trial`}
                        <ChevronRight className="ml-1 h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
                      </Link>
                    </Button>

                    {/* Features */}
                    <div className="space-y-3 pt-4 border-t border-border/50 flex-1">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        What&apos;s included
                      </p>
                      <ul className="space-y-2.5">
                        <li className="flex items-center gap-2 text-sm">
                          <span className="h-5 w-5 rounded-full border border-primary/50 grid place-content-center shrink-0">
                            <Check className="h-3 w-3 text-primary" />
                          </span>
                          <span>
                            {formatLimit(plan.limits.maxOrgs)} organization
                            {plan.limits.maxOrgs !== 1 ? "s" : ""}
                          </span>
                        </li>
                        <li className="flex items-center gap-2 text-sm">
                          <span className="h-5 w-5 rounded-full border border-primary/50 grid place-content-center shrink-0">
                            <Check className="h-3 w-3 text-primary" />
                          </span>
                          <span>
                            {formatLimit(plan.limits.maxProjects)} projects
                          </span>
                        </li>
                        <li className="flex items-center gap-2 text-sm">
                          <span className="h-5 w-5 rounded-full border border-primary/50 grid place-content-center shrink-0">
                            <Check className="h-3 w-3 text-primary" />
                          </span>
                          <span>
                            {formatLimit(plan.limits.maxSecrets)} secrets
                          </span>
                        </li>
                        <li className="flex items-center gap-2 text-sm">
                          <span className="h-5 w-5 rounded-full border border-primary/50 grid place-content-center shrink-0">
                            <Check className="h-3 w-3 text-primary" />
                          </span>
                          <span>
                            {plan.limits.maxMembers === 1
                              ? "Solo user"
                              : `Up to ${plan.limits.maxMembers} members`}
                          </span>
                        </li>
                        <li className="flex items-center gap-2 text-sm">
                          <span className="h-5 w-5 rounded-full border border-primary/50 grid place-content-center shrink-0">
                            <Check className="h-3 w-3 text-primary" />
                          </span>
                          <span>
                            {plan.limits.auditRetentionDays} days audit logs
                          </span>
                        </li>
                        {plan.limits.hasProjectPermissions && (
                          <li className="flex items-center gap-2 text-sm">
                            <span className="h-5 w-5 rounded-full border border-primary/50 grid place-content-center shrink-0">
                              <Check className="h-3 w-3 text-primary" />
                            </span>
                            <span>Project permissions</span>
                          </li>
                        )}
                        {plan.limits.hasPrioritySupport && (
                          <li className="flex items-center gap-2 text-sm">
                            <span className="h-5 w-5 rounded-full border border-primary/50 grid place-content-center shrink-0">
                              <Check className="h-3 w-3 text-primary" />
                            </span>
                            <span>Priority support</span>
                          </li>
                        )}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </motion.div>

        {/* Enterprise CTA */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.4 }}
          className="mt-12 text-center"
        >
          <p className="text-muted-foreground">
            Need more?{" "}
            <ContactDialog>
              <button className="text-primary hover:underline font-medium">
                Contact us for Enterprise pricing
              </button>
            </ContactDialog>
          </p>
        </motion.div>
      </div>
    </section>
  );
}
