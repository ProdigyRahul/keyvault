/**
 * Onboarding Layout - Split-screen matching auth pages
 * Left: Onboarding content with progress
 * Right: Animated spotlight (hidden on mobile)
 *
 * IMPORTANT: This layout includes a guard to redirect users who have already
 * completed onboarding back to the dashboard. This prevents access to
 * onboarding pages after completion.
 */

"use client";

import { useEffect, useState } from "react";
import { OnboardingProgress } from "@/components/onboarding/onboarding-progress";
import { ThemeToggle } from "@/components/theme-toggle";
import { AnimatedSpotlight } from "@/components/auth/spotlight";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSession, signOut } from "@/lib/auth-client";
import { lockVault } from "@/lib/vault/session";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const [statusChecked, setStatusChecked] = useState(false);
  const [canAccessOnboarding, setCanAccessOnboarding] = useState(false);

  // Guard: Redirect users who have already completed onboarding to dashboard
  useEffect(() => {
    // Wait for session to load
    if (isPending) return;

    // Redirect unauthenticated users to sign-in
    if (!session) {
      router.push("/sign-in");
      return;
    }

    const checkOnboardingStatus = async () => {
      try {
        const response = await fetch("/api/user/status");

        if (!response.ok) {
          // API error - allow access to onboarding (fail open for new users)
          console.error("Failed to check onboarding status:", response.status);
          setCanAccessOnboarding(true);
          setStatusChecked(true);
          return;
        }

        const data = await response.json();

        if (data.hasCompletedOnboarding) {
          // User already completed onboarding - redirect to dashboard
          router.push("/dashboard");
          return;
        }

        // User has NOT completed onboarding - allow access
        setCanAccessOnboarding(true);
        setStatusChecked(true);
      } catch (error) {
        // Network error - allow access to onboarding (fail open for new users)
        console.error("Failed to check onboarding status:", error);
        setCanAccessOnboarding(true);
        setStatusChecked(true);
      }
    };

    checkOnboardingStatus();
  }, [session, isPending, router]);

  const user = session?.user;
  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : user?.email?.slice(0, 2).toUpperCase() || "U";

  const handleSignOut = async () => {
    lockVault();
    try {
      await signOut();
    } catch (error) {
      console.error("Failed to sign out:", error);
    } finally {
      router.push("/sign-in");
    }
  };

  // Loading state while checking auth and onboarding status
  if (isPending || !session || !statusChecked || !canAccessOnboarding) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col md:flex-row font-sans w-full overflow-hidden bg-background text-foreground">
      {/* Left column: Onboarding content (50%) */}
      <section className="flex-1 flex flex-col p-6 md:p-8 relative z-10 min-h-dvh md:min-h-0">
        {/* Top bar - Theme toggle and user dropdown */}
        <div className="absolute top-4 right-4 z-50 flex items-center gap-3">
          <ThemeToggle />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background">
                <Avatar className="h-8 w-8 border-2 border-primary/20 hover:border-primary/50 transition-colors">
                  <AvatarImage src={user?.image || ""} alt={user?.name || ""} />
                  <AvatarFallback className="bg-primary/10 text-primary font-medium text-xs">
                    {initials}
                  </AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium">{user?.name || "User"}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {user?.email}
                  </p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleSignOut}
                className="cursor-pointer text-destructive focus:text-destructive focus:bg-destructive/10"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Centered content */}
        <div className="flex-1 flex flex-col justify-center w-full max-w-md mx-auto">
          {/* Progress stepper */}
          <div className="mb-8">
            <OnboardingProgress />
          </div>

          {/* Step content */}
          <div>{children}</div>
        </div>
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
