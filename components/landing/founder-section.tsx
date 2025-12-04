"use client";

import { motion } from "framer-motion";
import { SiGithub, SiX } from "@icons-pack/react-simple-icons";
import { SectionHeading } from "./section-heading";
import { ProfileCard, SpotlightCard } from "./animations";
import { Button } from "@/components/ui/button";

function LinkedinIcon({ className }: { className?: string }) {
  return (
    <svg
      role="img"
      viewBox="0 0 24 24"
      className={className}
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

export function FounderSection() {
  return (
    <section className="py-24 md:py-32 relative overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-linear-to-b from-transparent via-primary/2 to-transparent" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/10 rounded-full blur-[150px] opacity-30" />
      </div>

      <div className="container mx-auto px-4 md:px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
        >
          <SectionHeading
            badge="About"
            title="Built by developers,"
            highlightedText="for developers"
            description="KeyVault was born from the frustration of managing secrets across multiple projects and teams."
            className="mb-16"
          />
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12 items-stretch">
          {/* Founder Card */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="flex justify-center lg:justify-start"
          >
            <ProfileCard
              name="Rahul Mistry"
              title="Founder & Developer"
              handle=""
              status="Building in public"
              avatarUrl="/rahul.png"
              showUserInfo={true}
              enableTilt={true}
              className="w-full max-w-sm"
            />
          </motion.div>

          {/* Story */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="lg:col-span-2"
          >
            <SpotlightCard
              spotlightColor="rgba(34, 197, 94, 0.1)"
              className="p-6 md:p-8 h-full flex flex-col justify-center"
            >
              <blockquote className="text-lg md:text-xl text-muted-foreground leading-relaxed mb-6">
                &ldquo;I built KeyVault because I was tired of sharing API keys through
                Slack, storing them in plain text .env files, or using services that
                could technically read my secrets. Zero-knowledge shouldn&apos;t be a
                premium feature &mdash; it should be the default.&rdquo;
              </blockquote>

              <div className="flex items-center gap-4">
                <Button
                  variant="outline"
                  size="sm"
                  asChild
                  className="gap-2"
                >
                  <a
                    href="https://github.com/prodigyRahul"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <SiGithub className="h-4 w-4" />
                    GitHub
                  </a>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  asChild
                  className="gap-2"
                >
                  <a
                    href="https://x.com/_rahulmistry"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <SiX className="h-4 w-4" />
                    X
                  </a>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  asChild
                  className="gap-2"
                >
                  <a
                    href="https://linkedin.com/in/mistryrahul"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <LinkedinIcon className="h-4 w-4" />
                    LinkedIn
                  </a>
                </Button>
              </div>
            </SpotlightCard>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
