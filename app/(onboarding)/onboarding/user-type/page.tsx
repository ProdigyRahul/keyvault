/**
 * Onboarding Step 1: User Type Selection
 * Solo Developer vs Company/Team
 */

'use client';

import { useState, useEffect } from 'react';
import { useSession } from '@/lib/auth-client';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { saveOnboardingData, loadOnboardingData } from '@/lib/onboarding/storage';
import { validateStep1 } from '@/lib/onboarding/validation';
import { Loader2, User, Users } from 'lucide-react';
import type { Step1Data } from '@/lib/onboarding/storage';

export default function UserTypePage() {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const [userType, setUserType] = useState<'solo' | 'company' | ''>('');
  const [loading, setLoading] = useState(false);

  // Load saved data from sessionStorage on mount
  useEffect(() => {
    if (!session?.user?.id) return;

    const savedData = loadOnboardingData<Step1Data>(session.user.id, 1);
    if (savedData?.userType) {
      setUserType(savedData.userType);
    }
  }, [session]);

  // Show loading state while session is hydrating
  if (isPending) {
    return (
      <Card className="max-w-2xl mx-auto">
        <CardContent className="flex items-center justify-center p-8">
          <div className="flex flex-col items-center gap-2">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Loading...</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const handleContinue = async () => {
    // Guard against still-loading session
    if (isPending) {
      toast.info('Loading your session...');
      return;
    }

    // Guard against no session (shouldn't happen due to early return above, but defensive)
    if (!session?.user?.id) {
      toast.error('Session expired. Please sign in again.');
      router.push('/sign-in');
      return;
    }

    // Guard against no selection
    if (!userType) {
      toast.error('Please select an option to continue');
      return;
    }

    // Validate
    const validation = validateStep1({ userType });
    if (!validation.isValid) {
      toast.error(validation.errors[0]?.message || 'Please select an option');
      return;
    }

    setLoading(true);

    try {
      // Save to sessionStorage
      saveOnboardingData(session.user.id, 1, { userType });

      // Save to database
      const response = await fetch('/api/onboarding/save-step1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userType }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to save');
      }

      // Navigate to Step 2
      router.push('/onboarding/profile');
    } catch (error) {
      console.error('Failed to save user type:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to save. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Welcome to KeyVault</CardTitle>
        <CardDescription>
          Let&apos;s personalize your experience in just a few steps
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-3">
          <Label className="text-base font-medium">Are you a solo developer or part of a company?</Label>

          <RadioGroup value={userType} onValueChange={(value) => setUserType(value as 'solo' | 'company')}>
            {/* Solo Developer Option */}
            <div className="relative">
              <RadioGroupItem
                value="solo"
                id="solo"
                className="peer sr-only"
              />
              <Label
                htmlFor="solo"
                className="flex items-center gap-3 rounded-lg border-2 border-muted bg-background p-4 cursor-pointer hover:bg-accent hover:border-accent-foreground/20 peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-primary/5 transition-all"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 shrink-0">
                  <User className="h-5 w-5 text-primary" />
                </div>
                <div className="flex-1 text-left">
                  <p className="font-semibold">Solo Developer</p>
                  <p className="text-sm text-muted-foreground">
                    I&apos;m working on personal or freelance projects
                  </p>
                </div>
              </Label>
            </div>

            {/* Company/Team Option */}
            <div className="relative">
              <RadioGroupItem
                value="company"
                id="company"
                className="peer sr-only"
              />
              <Label
                htmlFor="company"
                className="flex items-center gap-3 rounded-lg border-2 border-muted bg-background p-4 cursor-pointer hover:bg-accent hover:border-accent-foreground/20 peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-primary/5 transition-all"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 shrink-0">
                  <Users className="h-5 w-5 text-primary" />
                </div>
                <div className="flex-1 text-left">
                  <p className="font-semibold">Company/Team</p>
                  <p className="text-sm text-muted-foreground">
                    I&apos;m part of a team or organization
                  </p>
                </div>
              </Label>
            </div>
          </RadioGroup>
        </div>
      </CardContent>

      <CardFooter className="flex justify-end">
        <Button onClick={handleContinue} disabled={loading || !userType || isPending}>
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
