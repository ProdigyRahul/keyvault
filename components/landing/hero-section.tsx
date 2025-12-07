"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { ArrowRight, Play, Shield, Users, Lock, Eye, EyeOff, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { GradientText } from "./gradient-text";
import { BlurText, Noise, GradualBlur } from "./animations";

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1, delayChildren: 0.2 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.2, 0.8, 0.2, 1] as const },
  },
};

const fakeRevealedValues: Record<string, string> = {
  STRIPE_SECRET_KEY: "sk_live_51Hb••••••••",
  DATABASE_URL: "postgres://user:••••",
  JWT_SECRET: "eyJhbGciOiJIUzI1••••",
};

export function HeroSection() {
  const [revealedSecrets, setRevealedSecrets] = useState<Set<number>>(new Set());
  const [copiedSecrets, setCopiedSecrets] = useState<Set<number>>(new Set());

  const toggleReveal = (index: number) => {
    setRevealedSecrets((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const handleCopy = (index: number) => {
    setCopiedSecrets((prev) => new Set(prev).add(index));
    setTimeout(() => {
      setCopiedSecrets((prev) => {
        const next = new Set(prev);
        next.delete(index);
        return next;
      });
    }, 1500);
  };

  return (
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden">
      {/* Noise overlay - static for performance */}
      <div className="absolute inset-0 -z-5 pointer-events-none">
        <Noise patternAlpha={8} patternSize={128} />
      </div>

      {/* Gradient Orbs */}
      <div className="absolute inset-0 -z-10">
        <div className="absolute top-1/4 left-1/4 w-[500px] h-[500px] bg-primary/20 rounded-full blur-[120px] animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] bg-primary/10 rounded-full blur-[100px] animate-pulse delay-1000" />

        {/* Grid Pattern */}
        <div
          className="absolute inset-0 opacity-[0.02]"
          style={{
            backgroundImage: `linear-gradient(var(--foreground) 1px, transparent 1px),
                             linear-gradient(90deg, var(--foreground) 1px, transparent 1px)`,
            backgroundSize: "60px 60px",
          }}
        />

        {/* Top fade */}
        <div className="absolute inset-x-0 top-0 h-40 bg-linear-to-b from-background to-transparent" />
      </div>

      {/* Gradual blur at bottom */}
      <GradualBlur
        position="bottom"
        height="8rem"
        strength={3}
        curve="bezier"
        opacity={0.8}
      />

      <div className="container mx-auto px-4 md:px-6 pt-32 pb-20">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center"
        >
          {/* Left Content */}
          <div className="space-y-8">
            {/* Badge */}
            <motion.div variants={itemVariants}>
              <Badge
                variant="outline"
                className="px-4 py-1.5 text-sm border-primary/30 bg-primary/5"
              >
                <span className="relative flex h-2 w-2 mr-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                </span>
                Zero-knowledge encryption
              </Badge>
            </motion.div>

            {/* Headline with BlurText */}
            <motion.div variants={itemVariants}>
              <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-serif font-semibold leading-[1.1] tracking-tight">
                <BlurText
                  text="Your API keys"
                  delay={100}
                  animateBy="words"
                  direction="top"
                  className="inline"
                />
                <br className="hidden sm:block" />
                <BlurText
                  text="deserve"
                  delay={200}
                  animateBy="words"
                  direction="top"
                  className="inline"
                />{" "}
                <motion.span
                  className="font-serif italic"
                  initial={{ opacity: 0, filter: "blur(10px)", y: -20 }}
                  animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
                  transition={{
                    duration: 0.6,
                    delay: 0.5,
                    ease: [0.2, 0.8, 0.2, 1] as const,
                  }}
                >
                  <GradientText>better protection</GradientText>
                </motion.span>
              </h1>
            </motion.div>

            {/* Description */}
            <motion.p
              variants={itemVariants}
              className="text-lg md:text-xl text-muted-foreground max-w-xl"
            >
              Client-side encryption means we literally cannot see your secrets.
              Built for teams who take security seriously.
            </motion.p>

            {/* CTAs */}
            <motion.div
              variants={itemVariants}
              className="flex flex-wrap gap-4"
            >
              <Button
                size="lg"
                asChild
                className="group h-12 px-6 text-base shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 transition-all"
              >
                <Link href="/sign-up">
                  Start Free
                  <ArrowRight className="ml-2 h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </Button>
              <Button
                variant="outline"
                size="lg"
                asChild
                className="h-12 px-6 text-base group"
              >
                <Link href="#demo">
                  <Play className="mr-2 h-4 w-4 group-hover:scale-110 transition-transform" />
                  Watch Demo
                </Link>
              </Button>
            </motion.div>

            {/* Social Proof */}
            <motion.div
              variants={itemVariants}
              className="flex flex-wrap items-center gap-6 pt-4"
            >
              <div className="flex items-center gap-2">
                <div className="flex -space-x-2">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-8 w-8 rounded-full border-2 border-background bg-linear-to-br from-primary/60 to-primary/40 flex items-center justify-center text-[10px] font-medium text-primary-foreground"
                    >
                      {String.fromCharCode(64 + i)}
                    </div>
                  ))}
                </div>
                <span className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">500+</span>{" "}
                  teams
                </span>
              </div>
              <div className="h-4 w-px bg-border" />
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Shield className="h-4 w-4 text-primary" />
                <span>SOC 2 Ready</span>
              </div>
            </motion.div>
          </div>

          {/* Right: Product Preview */}
          <motion.div variants={itemVariants} className="relative">
            {/* Glow behind card */}
            <div className="absolute inset-0 bg-primary/20 blur-[60px] rounded-3xl" />

            {/* Main Card */}
            <div className="relative bg-card/80 backdrop-blur-xl border border-border/50 rounded-2xl p-6 shadow-2xl">
              {/* Header */}
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Lock className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium text-sm">Production Secrets</p>
                    <p className="text-xs text-muted-foreground">
                      12 secrets encrypted
                    </p>
                  </div>
                </div>
                <Badge variant="secondary" className="text-xs">
                  <span className="h-1.5 w-1.5 rounded-full bg-green-500 mr-1.5" />
                  Vault Unlocked
                </Badge>
              </div>

              {/* Secrets List */}
              <div className="space-y-3">
                {[
                  {
                    key: "STRIPE_SECRET_KEY",
                    type: "API Key",
                    env: "Production",
                  },
                  {
                    key: "DATABASE_URL",
                    type: "Connection",
                    env: "Production",
                  },
                  { key: "JWT_SECRET", type: "Secret", env: "All" },
                ].map((secret, i) => (
                  <motion.div
                    key={secret.key}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.5 + i * 0.1 }}
                    className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border/50 group hover:border-primary/30 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded bg-primary/10 flex items-center justify-center text-primary text-xs font-mono">
                        {secret.key.slice(0, 2)}
                      </div>
                      <div>
                        <p className="font-mono text-sm">{secret.key}</p>
                        <p className="text-xs text-muted-foreground">
                          {secret.type}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs px-2 py-0.5 rounded bg-primary/10 text-primary">
                        {secret.env}
                      </span>
                      <AnimatePresence mode="wait">
                        <motion.span
                          key={revealedSecrets.has(i) ? "revealed" : "hidden"}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.15 }}
                          className="font-mono text-xs text-muted-foreground min-w-[90px] text-right"
                        >
                          {revealedSecrets.has(i)
                            ? fakeRevealedValues[secret.key]
                            : "••••••••"}
                        </motion.span>
                      </AnimatePresence>
                      <motion.button
                        onClick={() => toggleReveal(i)}
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.95 }}
                        className="p-1.5 rounded-md hover:bg-muted transition-colors"
                        aria-label={revealedSecrets.has(i) ? "Hide secret" : "Reveal secret"}
                      >
                        <AnimatePresence mode="wait">
                          <motion.div
                            key={revealedSecrets.has(i) ? "eyeoff" : "eye"}
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.8 }}
                            transition={{ duration: 0.12 }}
                          >
                            {revealedSecrets.has(i) ? (
                              <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                            ) : (
                              <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                            )}
                          </motion.div>
                        </AnimatePresence>
                      </motion.button>
                      <motion.button
                        onClick={() => handleCopy(i)}
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        className="p-1.5 rounded-md hover:bg-muted transition-colors"
                        aria-label="Copy secret"
                      >
                        <AnimatePresence mode="wait">
                          <motion.div
                            key={copiedSecrets.has(i) ? "check" : "copy"}
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.8 }}
                            transition={{ duration: 0.12 }}
                          >
                            {copiedSecrets.has(i) ? (
                              <Check className="h-3.5 w-3.5 text-green-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                            )}
                          </motion.div>
                        </AnimatePresence>
                      </motion.button>
                    </div>
                  </motion.div>
                ))}
              </div>

              {/* Footer */}
              <div className="mt-4 pt-4 border-t border-border/50 flex items-center justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Users className="h-3 w-3" />3 team members
                </span>
                <span>Last accessed 2m ago</span>
              </div>
            </div>

          </motion.div>
        </motion.div>
      </div>

      {/* Bottom Gradient */}
      <div className="absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-background to-transparent pointer-events-none" />
    </section>
  );
}
