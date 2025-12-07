"use client";

import { motion } from "framer-motion";
import { Shield, Lock, Eye, Server, Key, CheckCircle2 } from "lucide-react";
import { GradientText } from "./gradient-text";
import { DecryptedText, SpotlightCard } from "./animations";

const securityFeatures = [
  {
    icon: Eye,
    title: "Zero-Knowledge Architecture",
    description:
      "Your master password never leaves your browser. We can't access your secrets even if we wanted to.",
    spotlightColor: "rgba(34, 197, 94, 0.12)" as const,
  },
  {
    icon: Lock,
    title: "AES-256-GCM Encryption",
    description:
      "Military-grade encryption with authenticated encryption. Every secret has a unique IV.",
    spotlightColor: "rgba(34, 197, 94, 0.12)" as const,
  },
  {
    icon: Key,
    title: "PBKDF2 Key Derivation",
    description:
      "600,000 iterations for deriving encryption keys. Resistant to brute-force attacks.",
    spotlightColor: "rgba(34, 197, 94, 0.12)" as const,
  },
  {
    icon: Server,
    title: "AAD Binding",
    description:
      "Additional authenticated data binds secrets to their context, preventing tampering.",
    spotlightColor: "rgba(34, 197, 94, 0.12)" as const,
  },
];

export function SecuritySection() {
  return (
    <section
      id="security"
      className="py-24 md:py-32 relative overflow-hidden"
    >
      {/* Background */}
      <div className="absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-gradient-to-b from-background via-primary/[0.03] to-background" />
        <div className="absolute top-0 right-0 w-[200px] h-[200px] sm:w-[300px] sm:h-[300px] md:w-[400px] md:h-[400px] lg:w-[500px] lg:h-[500px] bg-primary/10 rounded-full blur-[150px] opacity-30" />
        <div className="absolute bottom-0 left-0 w-[150px] h-[150px] sm:w-[250px] sm:h-[250px] md:w-[300px] md:h-[300px] lg:w-[400px] lg:h-[400px] bg-primary/10 rounded-full blur-[120px] opacity-30" />
      </div>

      <div className="container mx-auto px-4 md:px-6">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
          {/* Left Content */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6">
              <Shield className="h-4 w-4" />
              Security First
            </div>

            <h2 className="text-3xl md:text-4xl lg:text-5xl font-serif font-semibold tracking-tight mb-6">
              We literally{" "}
              <span className="font-serif italic">
                <GradientText>cannot</GradientText>
              </span>{" "}
              <DecryptedText
                text="see your keys"
                speed={40}
                maxIterations={15}
                sequential={true}
                revealDirection="start"
                animateOn="view"
                className="font-serif"
                encryptedClassName="text-primary/50 font-mono"
              />
            </h2>

            <p className="text-lg text-muted-foreground mb-8">
              Unlike traditional secrets managers, KeyVault uses client-side
              encryption. Your secrets are encrypted in your browser before they
              ever reach our servers. Even with full database access, we can only
              see{" "}
              <DecryptedText
                text="encrypted blobs"
                speed={50}
                maxIterations={12}
                animateOn="hover"
                className="text-primary font-medium cursor-pointer"
                encryptedClassName="text-primary/70 font-mono"
              />
              .
            </p>

            <div className="space-y-4">
              {[
                "Encryption happens in your browser",
                "Master password never transmitted",
                "RSA-3072 for secure key sharing",
                "Open-source cryptography libraries",
              ].map((item, i) => (
                <motion.div
                  key={item}
                  initial={{ opacity: 0, x: -20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.2 + i * 0.1 }}
                  className="flex items-center gap-3"
                >
                  <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                  <span className="text-sm">{item}</span>
                </motion.div>
              ))}
            </div>
          </motion.div>

          {/* Right: Security Cards */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="grid sm:grid-cols-2 gap-4"
          >
            {securityFeatures.map((feature, i) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 0.3 + i * 0.1 }}
              >
                <SpotlightCard
                  spotlightColor={feature.spotlightColor}
                  className="p-5 h-full hover:border-primary/30 transition-all duration-300 group"
                >
                  <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                    <feature.icon className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="font-medium mb-2">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {feature.description}
                  </p>
                </SpotlightCard>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
