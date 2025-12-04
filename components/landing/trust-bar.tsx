"use client";

import { motion } from "framer-motion";

// Abstract company logos as simple geometric shapes
const logos = [
  { name: "Acme", shape: "circle" },
  { name: "Globex", shape: "square" },
  { name: "Initech", shape: "diamond" },
  { name: "Umbrella", shape: "hexagon" },
  { name: "Hooli", shape: "triangle" },
  { name: "Pied Piper", shape: "circle" },
];

function LogoShape({ shape }: { shape: string }) {
  switch (shape) {
    case "circle":
      return <div className="w-8 h-8 rounded-full border-2 border-current" />;
    case "square":
      return <div className="w-7 h-7 rounded border-2 border-current" />;
    case "diamond":
      return <div className="w-6 h-6 rotate-45 border-2 border-current" />;
    case "hexagon":
      return (
        <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 2L21 7V17L12 22L3 17V7L12 2Z" />
        </svg>
      );
    case "triangle":
      return (
        <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 3L22 20H2L12 3Z" />
        </svg>
      );
    default:
      return <div className="w-8 h-8 rounded border-2 border-current" />;
  }
}

export function TrustBar() {
  return (
    <section className="py-16 border-y border-border/30">
      <div className="container mx-auto px-4 md:px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-8"
        >
          <p className="text-sm text-muted-foreground">
            Trusted by developers at leading companies
          </p>
        </motion.div>

        <div className="relative overflow-hidden">
          {/* Gradient masks */}
          <div className="absolute left-0 top-0 bottom-0 w-20 bg-gradient-to-r from-background to-transparent z-10" />
          <div className="absolute right-0 top-0 bottom-0 w-20 bg-gradient-to-l from-background to-transparent z-10" />

          {/* Scrolling logos */}
          <motion.div
            className="flex gap-16 items-center"
            animate={{ x: [0, -400] }}
            transition={{
              duration: 20,
              repeat: Infinity,
              ease: "linear",
            }}
          >
            {[...logos, ...logos].map((logo, i) => (
              <div
                key={`${logo.name}-${i}`}
                className="flex items-center gap-3 text-muted-foreground/40 shrink-0"
              >
                <LogoShape shape={logo.shape} />
                <span className="font-medium text-lg">{logo.name}</span>
              </div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
