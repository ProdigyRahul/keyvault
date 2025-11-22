"use client";

import { ThemeToggle } from "@/components/theme-toggle";
import { AnimatedSpotlight } from "@/components/auth/spotlight";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh flex flex-col md:flex-row font-sans w-full overflow-hidden bg-background text-foreground">
      {/* Left column: Auth content (50%) */}
      <section className="flex-1 flex items-center justify-center p-6 md:p-8 relative z-10 min-h-dvh md:min-h-0">
        {/* Theme toggle in top-right of left panel */}
        <div className="absolute top-4 right-4 z-50">
          <ThemeToggle />
        </div>

        <div className="w-full max-w-md">{children}</div>
      </section>

      {/* Right column: Animated Spotlight (50%) - hidden on mobile */}
      <section className="hidden md:flex flex-1 relative p-4 overflow-hidden">
        <div className="animate-slide-right animate-delay-300 w-full h-full">
          <AnimatedSpotlight />
        </div>
      </section>
    </div>
  );
}
