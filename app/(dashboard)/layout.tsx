"use client";

import { AppSidebar } from "@/components/dashboard/app-sidebar";
import { DashboardHeader } from "@/components/dashboard/header";
import { TrialBanner } from "@/components/dashboard/trial-banner";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useSession } from "@/lib/auth-client";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { isVaultUnlocked } from "@/lib/vault/session";
import { OrganizationProvider, useOrganization } from "@/contexts/organization-context";
import { BreadcrumbProvider } from "@/contexts/breadcrumb-context";
import { useRSAKeyPair } from "@/hooks/use-rsa-keypair";
import { toast } from "sonner";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);
  const keypairGenerationAttemptedRef = useRef(false);

  // RSA keypair auto-generation hook
  const { hasKeypair, isLoading: isLoadingKeypair, generateKeypair } = useRSAKeyPair();

  // Check authentication
  useEffect(() => {
    if (!isPending && !session) {
      router.push("/sign-in");
    }
  }, [session, isPending, router]);

  // Check onboarding status FIRST (before vault unlock check)
  useEffect(() => {
    if (!isPending && session) {
      const checkOnboarding = async () => {
        try {
          const response = await fetch('/api/user/status');
          
          if (!response.ok) {
            // Treat API failure as incomplete onboarding
            console.error('Failed to check onboarding status:', response.status);
            setHasCompletedOnboarding(false);
            setOnboardingChecked(true);
            router.push('/onboarding/user-type');
            return;
          }

          const data = await response.json();
          setHasCompletedOnboarding(data.hasCompletedOnboarding);

          // Redirect to onboarding if not completed
          if (!data.hasCompletedOnboarding) {
            setOnboardingChecked(true);
            router.push('/onboarding/user-type');
            return;
          }

          setOnboardingChecked(true);
        } catch (error) {
          // Treat network error as incomplete onboarding
          console.error('Failed to check onboarding status:', error);
          setHasCompletedOnboarding(false);
          setOnboardingChecked(true);
          router.push('/onboarding/user-type');
        }
      };

      checkOnboarding();
    }
  }, [session, isPending, router]);

  // Check vault unlock status (only if onboarding is complete)
  useEffect(() => {
    if (!isPending && session && onboardingChecked && hasCompletedOnboarding) {
      if (!isVaultUnlocked()) {
        // Redirect to unlock page, preserving intended destination
        router.push(`/unlock?redirectTo=${encodeURIComponent(pathname)}`);
      }
    }
  }, [session, isPending, pathname, router, onboardingChecked, hasCompletedOnboarding]);

  // Auto-generate RSA keypair when vault is unlocked (runs once per session)
  useEffect(() => {
    // Only run if:
    // 1. User is authenticated and onboarding is complete
    // 2. Vault is unlocked (has encryption key in sessionStorage)
    // 3. Keypair check has completed
    // 4. User doesn't have a keypair
    // 5. Haven't already attempted generation this session
    if (
      !isPending &&
      session &&
      hasCompletedOnboarding &&
      isVaultUnlocked() &&
      !isLoadingKeypair &&
      !hasKeypair &&
      !keypairGenerationAttemptedRef.current
    ) {
      console.log("Auto-generating RSA keypair for user...");
      keypairGenerationAttemptedRef.current = true; // Prevent multiple attempts
      toast.info("Setting up encryption keys...", { duration: 2000 });
      generateKeypair();
    }
  }, [
    isPending,
    session,
    hasCompletedOnboarding,
    isLoadingKeypair,
    hasKeypair,
    generateKeypair,
  ]);

  // Loading state (auth or onboarding check)
  if (isPending || !session || !onboardingChecked || !hasCompletedOnboarding) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  // Vault locked - show loading while redirecting (only if onboarding complete)
  if (hasCompletedOnboarding && !isVaultUnlocked()) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  // Vault unlocked - render dashboard
  return (
    <BreadcrumbProvider>
      <OrganizationProvider>
        <DashboardLayoutContent>{children}</DashboardLayoutContent>
      </OrganizationProvider>
    </BreadcrumbProvider>
  );
}

function DashboardLayoutContent({ children }: { children: React.ReactNode }) {
  const { isSwitchingOrg } = useOrganization();

  return (
    <SidebarProvider>
      {/* Skip to main content link for keyboard accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-foreground focus:rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>
      <AppSidebar />
      <SidebarInset>
        <DashboardHeader />
        <TrialBanner />
        <div className="flex flex-1 flex-col">
          <main id="main-content" className="flex-1 overflow-auto relative" tabIndex={-1}>
            {isSwitchingOrg && (
              <div className="absolute inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center">
                <div className="flex flex-col items-center gap-3">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                  <p className="text-sm text-muted-foreground">Switching organization...</p>
                </div>
              </div>
            )}
            {children}
          </main>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
