/**
 * Dashboard Page
 * Main dashboard with stats overview
 */

"use client";

import { useSession, signOut } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DashboardStats } from "@/components/dashboard/dashboard-stats";
import { GettingStarted } from "@/components/dashboard/getting-started";
import { clearAllOnboardingDataGlobal } from "@/lib/onboarding/storage";

export default function DashboardPage() {
  const { data: session } = useSession();
  const router = useRouter();

  const handleSignOut = async () => {
    clearAllOnboardingDataGlobal();
    await signOut();
    router.push("/sign-in");
  };

  // Extract first name from full name
  const getFirstName = (fullName: string | undefined) => {
    if (!fullName) return null;
    return fullName.split(" ")[0];
  };

  // Get display name (first name or email username)
  const getDisplayName = () => {
    const firstName = getFirstName(session?.user?.name);
    if (firstName) return firstName;

    const email = session?.user?.email;
    if (email) {
      const username = email.split("@")[0];
      return username.charAt(0).toUpperCase() + username.slice(1);
    }

    return "there";
  };

  if (!session?.user) {
    return null;
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">
            Welcome back, {getDisplayName()}
          </h1>
          <p className="text-muted-foreground mt-1">
            Here&apos;s what&apos;s happening with your secrets
          </p>
        </div>
        <Button variant="outline" onClick={handleSignOut}>
          Sign out
        </Button>
      </div>

      {/* Getting Started Checklist */}
      <GettingStarted />

      {/* Dashboard Stats */}
      <DashboardStats />
    </div>
  );
}
