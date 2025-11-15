/**
 * Onboarding Step 2: Profile Information
 * Conditional form based on user type (solo vs company)
 */

'use client';

import { useState, useEffect } from 'react';
import { useSession } from '@/lib/auth-client';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { saveOnboardingData, loadOnboardingData } from '@/lib/onboarding/storage';
import {
  validateStep2,
  SOLO_GOAL_OPTIONS,
  API_KEY_COUNT_OPTIONS,
  COMPANY_USE_CASE_OPTIONS,
  TEAM_SIZE_OPTIONS,
  USER_ROLE_OPTIONS,
  INTEGRATION_OPTIONS,
} from '@/lib/onboarding/validation';
import { Loader2 } from 'lucide-react';
import type { Step1Data, Step2Data } from '@/lib/onboarding/storage';

export default function ProfilePage() {
  const { data: session } = useSession();
  const router = useRouter();
  const [userType, setUserType] = useState<'solo' | 'company' | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchingProgress, setFetchingProgress] = useState(true);

  // Solo developer fields
  const [primaryGoal, setPrimaryGoal] = useState('');
  const [apiKeyCount, setApiKeyCount] = useState('');

  // Company fields
  const [companyName, setCompanyName] = useState('');
  const [teamSizeRange, setTeamSizeRange] = useState('');
  const [userRole, setUserRole] = useState('');
  const [primaryUseCase, setPrimaryUseCase] = useState('');

  // Common fields
  const [interestedIntegrations, setInterestedIntegrations] = useState<string[]>([]);

  // Fetch user type and progress on mount
  useEffect(() => {
    const fetchProgress = async () => {
      if (!session?.user?.id) {
        setFetchingProgress(false);
        return;
      }

      try {
        // First, try to load from sessionStorage
        const savedStep1 = loadOnboardingData<Step1Data>(session.user.id, 1);
        if (savedStep1?.userType) {
          setUserType(savedStep1.userType);
        }

        // Fetch from database as fallback
        const response = await fetch('/api/onboarding/progress');
        if (response.ok) {
          const data = await response.json();

          // If user hasn't completed Step 1, redirect back
          if (!data.userType || data.currentStep < 1) {
            toast.error('Please complete Step 1 first');
            router.push('/onboarding/user-type');
            return;
          }

          setUserType(data.userType);

          // Load saved Step 2 data from sessionStorage
          const savedStep2 = loadOnboardingData<Step2Data>(session.user.id, 2);
          if (savedStep2) {
            setPrimaryGoal(savedStep2.primaryGoal || '');
            setApiKeyCount(savedStep2.apiKeyCount || '');
            setCompanyName(savedStep2.companyName || '');
            setTeamSizeRange(savedStep2.teamSizeRange || '');
            setUserRole(savedStep2.userRole || '');
            setPrimaryUseCase(savedStep2.primaryUseCase || '');
            setInterestedIntegrations(savedStep2.interestedIntegrations || []);
          }
        }
      } catch (error) {
        console.error('Failed to fetch progress:', error);
        toast.error('Failed to load progress');
      } finally {
        setFetchingProgress(false);
      }
    };

    fetchProgress();
  }, [session, router]);

  const toggleIntegration = (integration: string) => {
    setInterestedIntegrations((prev) =>
      prev.includes(integration)
        ? prev.filter((i) => i !== integration)
        : [...prev, integration]
    );
  };

  const handleSkip = async () => {
    if (!session?.user?.id) return;

    setLoading(true);

    try {
      // Call skip API
      const response = await fetch('/api/onboarding/skip-step2', {
        method: 'POST',
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to skip');
      }

      // Navigate to Step 3
      router.push('/onboarding/master-password');
    } catch (error) {
      console.error('Failed to skip:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to skip');
    } finally {
      setLoading(false);
    }
  };

  const handleContinue = async () => {
    if (!session?.user?.id || !userType) return;

    // Prepare data based on user type
    const formData: Step2Data = {
      primaryGoal: userType === 'solo' ? primaryGoal : undefined,
      apiKeyCount: userType === 'solo' ? apiKeyCount : undefined,
      companyName: userType === 'company' ? companyName : undefined,
      teamSizeRange: userType === 'company' ? teamSizeRange : undefined,
      userRole: userType === 'company' ? userRole : undefined,
      primaryUseCase: userType === 'company' ? primaryUseCase : undefined,
      interestedIntegrations,
    };

    // Validate (Continue button clicked, so isSkip = false)
    const validation = validateStep2(formData, userType, false);
    if (!validation.isValid) {
      toast.error(validation.errors[0]?.message || 'Please fill required fields');
      return;
    }

    setLoading(true);

    try {
      // Save to sessionStorage
      saveOnboardingData(session.user.id, 2, formData);

      // Save to database
      const response = await fetch('/api/onboarding/save-step2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to save');
      }

      // Navigate to Step 3
      router.push('/onboarding/master-password');
    } catch (error) {
      console.error('Failed to save profile:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to save. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Loading state
  if (fetchingProgress || !userType) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>
          {userType === 'solo' ? 'Tell us about your projects' : 'Tell us about your team'}
        </CardTitle>
        <CardDescription>
          This helps us personalize your experience (optional)
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {userType === 'solo' ? (
          // Solo Developer Fields
          <>
            <div className="space-y-2">
              <Label htmlFor="primaryGoal">
                Primary Goal <span className="text-destructive">*</span>
              </Label>
              <Select value={primaryGoal} onValueChange={setPrimaryGoal}>
                <SelectTrigger id="primaryGoal">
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
              <Label htmlFor="apiKeyCount">How many API keys do you manage?</Label>
              <Select value={apiKeyCount} onValueChange={setApiKeyCount}>
                <SelectTrigger id="apiKeyCount">
                  <SelectValue placeholder="Select range (optional)" />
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
          // Company Fields
          <>
            <div className="space-y-2">
              <Label htmlFor="primaryUseCase">
                Primary use case <span className="text-destructive">*</span>
              </Label>
              <Select value={primaryUseCase} onValueChange={setPrimaryUseCase}>
                <SelectTrigger id="primaryUseCase">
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
              <Label htmlFor="companyName">Company name</Label>
              <Input
                id="companyName"
                type="text"
                placeholder="Your company name (optional)"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="teamSize">Team size</Label>
              <Select value={teamSizeRange} onValueChange={setTeamSizeRange}>
                <SelectTrigger id="teamSize">
                  <SelectValue placeholder="Select team size (optional)" />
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
              <Label htmlFor="userRole">Your role</Label>
              <Select value={userRole} onValueChange={setUserRole}>
                <SelectTrigger id="userRole">
                  <SelectValue placeholder="Select your role (optional)" />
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
          </>
        )}

        {/* Common: Integrations */}
        <div className="space-y-2">
          <Label>Interested in integrations?</Label>
          <div className="flex flex-wrap gap-2">
            {INTEGRATION_OPTIONS.map((integration) => (
              <button
                key={integration.value}
                type="button"
                onClick={() => toggleIntegration(integration.value)}
                className={`px-3 py-1.5 rounded-full text-sm transition-colors ${
                  interestedIntegrations.includes(integration.value)
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80'
                }`}
              >
                {integration.label}
              </button>
            ))}
          </div>
        </div>
      </CardContent>

      <CardFooter className="flex justify-between">
        <Button
          variant="outline"
          onClick={handleSkip}
          disabled={loading}
          className="bg-muted hover:bg-muted/80"
        >
          Skip for now
        </Button>
        <Button onClick={handleContinue} disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            'Continue'
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}
