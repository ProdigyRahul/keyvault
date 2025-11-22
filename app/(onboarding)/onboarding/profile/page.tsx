/**
 * Onboarding Step 2: Profile Information
 * Conditional form based on user type (solo vs company)
 */

"use client";

import { useState, useEffect } from "react";
import { useSession } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { saveOnboardingData, loadOnboardingData } from "@/lib/onboarding/storage";
import {
  validateStep2,
  SOLO_GOAL_OPTIONS,
  API_KEY_COUNT_OPTIONS,
  COMPANY_USE_CASE_OPTIONS,
  TEAM_SIZE_OPTIONS,
  USER_ROLE_OPTIONS,
  INTEGRATION_OPTIONS,
} from "@/lib/onboarding/validation";
import { Loader2 } from "lucide-react";
import type { Step1Data, Step2Data } from "@/lib/onboarding/storage";

export default function ProfilePage() {
  const { data: session } = useSession();
  const router = useRouter();
  const [userType, setUserType] = useState<"solo" | "company" | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchingProgress, setFetchingProgress] = useState(true);

  const [primaryGoal, setPrimaryGoal] = useState("");
  const [apiKeyCount, setApiKeyCount] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [teamSizeRange, setTeamSizeRange] = useState("");
  const [userRole, setUserRole] = useState("");
  const [primaryUseCase, setPrimaryUseCase] = useState("");
  const [interestedIntegrations, setInterestedIntegrations] = useState<string[]>([]);

  useEffect(() => {
    const fetchProgress = async () => {
      if (!session?.user?.id) {
        setFetchingProgress(false);
        return;
      }
      try {
        const savedStep1 = loadOnboardingData<Step1Data>(session.user.id, 1);
        if (savedStep1?.userType) setUserType(savedStep1.userType);

        const response = await fetch("/api/onboarding/progress");
        if (response.ok) {
          const data = await response.json();
          if (!data.userType || data.currentStep < 1) {
            toast.error("Please complete Step 1 first");
            router.push("/onboarding/user-type");
            return;
          }
          setUserType(data.userType);

          const savedStep2 = loadOnboardingData<Step2Data>(session.user.id, 2);
          if (savedStep2) {
            setPrimaryGoal(savedStep2.primaryGoal || "");
            setApiKeyCount(savedStep2.apiKeyCount || "");
            setCompanyName(savedStep2.companyName || "");
            setTeamSizeRange(savedStep2.teamSizeRange || "");
            setUserRole(savedStep2.userRole || "");
            setPrimaryUseCase(savedStep2.primaryUseCase || "");
            setInterestedIntegrations(savedStep2.interestedIntegrations || []);
          }
        }
      } catch (error) {
        console.error("Failed to fetch progress:", error);
      } finally {
        setFetchingProgress(false);
      }
    };
    fetchProgress();
  }, [session, router]);

  const toggleIntegration = (integration: string) => {
    setInterestedIntegrations((prev) =>
      prev.includes(integration) ? prev.filter((i) => i !== integration) : [...prev, integration]
    );
  };

  const handleContinue = async () => {
    if (!session?.user?.id || !userType) return;

    const formData: Step2Data = {
      primaryGoal: userType === "solo" ? primaryGoal : undefined,
      apiKeyCount: userType === "solo" ? apiKeyCount : undefined,
      companyName: userType === "company" ? companyName : undefined,
      teamSizeRange: userType === "company" ? teamSizeRange : undefined,
      userRole: userType === "company" ? userRole : undefined,
      primaryUseCase: userType === "company" ? primaryUseCase : undefined,
      interestedIntegrations,
    };

    const validation = validateStep2(formData, userType);
    if (!validation.isValid) {
      toast.error(validation.errors[0]?.message || "Please fill required fields");
      return;
    }

    setLoading(true);
    try {
      saveOnboardingData(session.user.id, 2, formData);
      const response = await fetch("/api/onboarding/save-step2", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to save");
      }
      router.push("/onboarding/master-password");
    } catch (error) {
      console.error("Failed to save profile:", error);
      toast.error(error instanceof Error ? error.message : "Failed to save. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (fetchingProgress || !userType) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <div>
        <h1 className="text-4xl md:text-5xl font-serif font-semibold leading-tight tracking-tight">
          {userType === "solo" ? "Your Projects" : "Your Team"}
        </h1>
        <p className="mt-2 text-muted-foreground">
          This helps us personalize your experience
        </p>
      </div>

      {/* Form fields */}
      <div className="space-y-4">
        {userType === "solo" ? (
          <>
            <div className="space-y-2">
              <Label className="text-sm font-medium">
                Primary Goal <span className="text-destructive">*</span>
              </Label>
              <Select value={primaryGoal} onValueChange={setPrimaryGoal}>
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Select your main goal" />
                </SelectTrigger>
                <SelectContent>
                  {SOLO_GOAL_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">How many API keys do you manage?</Label>
              <Select value={apiKeyCount} onValueChange={setApiKeyCount}>
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Select range" />
                </SelectTrigger>
                <SelectContent>
                  {API_KEY_COUNT_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-2">
              <Label className="text-sm font-medium">
                Primary use case <span className="text-destructive">*</span>
              </Label>
              <Select value={primaryUseCase} onValueChange={setPrimaryUseCase}>
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Select primary use case" />
                </SelectTrigger>
                <SelectContent>
                  {COMPANY_USE_CASE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">Company name</Label>
              <Input
                placeholder="Your company name"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Team size</Label>
                <Select value={teamSizeRange} onValueChange={setTeamSizeRange}>
                  <SelectTrigger className="rounded-xl">
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    {TEAM_SIZE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium">Your role</Label>
                <Select value={userRole} onValueChange={setUserRole}>
                  <SelectTrigger className="rounded-xl">
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    {USER_ROLE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </>
        )}

        {/* Integrations */}
        <div className="space-y-2">
          <Label className="text-sm font-medium">
            Interested in integrations? <span className="text-muted-foreground">(optional)</span>
          </Label>
          <div className="flex flex-wrap gap-2">
            {INTEGRATION_OPTIONS.map((integration) => (
              <button
                key={integration.value}
                type="button"
                onClick={() => toggleIntegration(integration.value)}
                className={`px-3 py-1.5 rounded-full text-sm transition-all ${
                  interestedIntegrations.includes(integration.value)
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              >
                {integration.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Continue button */}
      <Button
        onClick={handleContinue}
        disabled={loading}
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
    </div>
  );
}
