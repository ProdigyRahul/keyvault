/**
 * Onboarding Step 1: User Type Selection
 * Solo Developer vs Company/Team
 */

"use client";

import { useState, useEffect } from "react";
import { useSession } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { saveOnboardingData, loadOnboardingData } from "@/lib/onboarding/storage";
import { validateStep1 } from "@/lib/onboarding/validation";
import { Loader2, User, Users } from "lucide-react";
import type { Step1Data } from "@/lib/onboarding/storage";

export default function UserTypePage() {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const [userType, setUserType] = useState<"solo" | "company" | "">("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!session?.user?.id) return;
    const savedData = loadOnboardingData<Step1Data>(session.user.id, 1);
    if (savedData?.userType) {
      setUserType(savedData.userType);
    }
  }, [session]);

  if (isPending) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const handleContinue = async () => {
    if (isPending) return;
    if (!session?.user?.id) {
      toast.error("Session expired. Please sign in again.");
      router.push("/sign-in");
      return;
    }
    if (!userType) {
      toast.error("Please select an option to continue");
      return;
    }

    const validation = validateStep1({ userType });
    if (!validation.isValid) {
      toast.error(validation.errors[0]?.message || "Please select an option");
      return;
    }

    setLoading(true);
    try {
      saveOnboardingData(session.user.id, 1, { userType });
      const response = await fetch("/api/onboarding/save-step1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userType }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to save");
      }
      router.push("/onboarding/profile");
    } catch (error) {
      console.error("Failed to save user type:", error);
      toast.error(error instanceof Error ? error.message : "Failed to save. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <div>
        <h1 className="text-4xl md:text-5xl font-serif font-semibold leading-tight tracking-tight">
          About You
        </h1>
        <p className="mt-2 text-muted-foreground">
          Help us personalize your KeyVault experience
        </p>
      </div>

      {/* Selection */}
      <div className="space-y-3">
        <Label className="text-sm font-medium text-muted-foreground">
          Are you a solo developer or part of a company?
        </Label>

        <RadioGroup
          value={userType}
          onValueChange={(value) => setUserType(value as "solo" | "company")}
          className="space-y-3"
        >
          <div className="relative">
            <RadioGroupItem value="solo" id="solo" className="peer sr-only" />
            <Label
              htmlFor="solo"
              className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 cursor-pointer hover:bg-accent/50 peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-primary/5 transition-all"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 shrink-0">
                <User className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="font-medium">Solo Developer</p>
                <p className="text-sm text-muted-foreground">
                  Personal or freelance projects
                </p>
              </div>
            </Label>
          </div>

          <div className="relative">
            <RadioGroupItem value="company" id="company" className="peer sr-only" />
            <Label
              htmlFor="company"
              className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 cursor-pointer hover:bg-accent/50 peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-primary/5 transition-all"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 shrink-0">
                <Users className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="font-medium">Company/Team</p>
                <p className="text-sm text-muted-foreground">
                  Part of a team or organization
                </p>
              </div>
            </Label>
          </div>
        </RadioGroup>
      </div>

      {/* Continue button */}
      <Button
        onClick={handleContinue}
        disabled={loading || !userType || isPending}
        className="w-full rounded-2xl py-6 font-medium text-base shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
      >
        {loading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Saving...
          </>
        ) : (
          "Continue"
        )}
      </Button>

      <p className="text-xs text-center text-muted-foreground">
        You can change this later in Settings
      </p>
    </div>
  );
}
