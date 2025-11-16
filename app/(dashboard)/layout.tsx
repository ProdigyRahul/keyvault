"use client";

import { AppSidebar } from "@/components/dashboard/app-sidebar";
import { DashboardHeader } from "@/components/dashboard/header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useSession } from "@/lib/auth-client";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { isVaultUnlocked } from "@/lib/vault/session";
import { OrganizationProvider } from "@/contexts/organization-context";
import { BreadcrumbProvider } from "@/contexts/breadcrumb-context";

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
        <SidebarProvider>
          <AppSidebar />
          <SidebarInset>
            <DashboardHeader />
            <div className="flex flex-1 flex-col">
              <main className="flex-1 overflow-auto p-6">{children}</main>
            </div>
          </SidebarInset>
        </SidebarProvider>
      </OrganizationProvider>
    </BreadcrumbProvider>
  );
}
