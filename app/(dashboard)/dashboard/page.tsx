/**
 * Dashboard Page
 * Main dashboard with vault unlock modal and onboarding check
 */

'use client';

import { useState, useEffect } from 'react';
import { useSession, signOut } from '@/lib/auth-client';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { UnlockVaultModal } from '@/components/dashboard/unlock-vault-modal';
import { isVaultUnlocked, updateActivity } from '@/lib/vault/session';
import { clearAllOnboardingDataGlobal } from '@/lib/onboarding/storage';
import { Info, Loader2 } from 'lucide-react';

export default function DashboardPage() {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [userStatus, setUserStatus] = useState<{
    hasCompletedOnboarding: boolean;
    hasSetMasterPassword: boolean;
  } | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  // Check user onboarding status on mount
  useEffect(() => {
    if (!session?.user) {
      setStatusLoading(false);
      return;
    }

    const fetchUserStatus = async () => {
      try {
        const response = await fetch('/api/user/status');
        if (response.ok) {
          const data = await response.json();
          setUserStatus(data);

          // Redirect to onboarding if not completed
          if (!data.hasCompletedOnboarding) {
            router.push('/onboarding/user-type');
            return;
          }

          // Show unlock modal if vault is locked
          if (data.hasSetMasterPassword && !isVaultUnlocked()) {
            setShowUnlockModal(true);
          }
        }
      } catch (error) {
        console.error('Failed to fetch user status:', error);
      } finally {
        setStatusLoading(false);
      }
    };

    fetchUserStatus();
  }, [session, router]);

  // Update activity timestamp on user interaction
  useEffect(() => {
    const handleActivity = () => updateActivity();

    window.addEventListener('mousemove', handleActivity);
    window.addEventListener('keydown', handleActivity);
    window.addEventListener('click', handleActivity);

    return () => {
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('click', handleActivity);
    };
  }, []);

  const handleSignOut = async () => {
    // Clear all onboarding data from sessionStorage
    clearAllOnboardingDataGlobal();

    await signOut();
    router.push('/sign-in');
  };

  const handleVaultUnlocked = () => {
    // Vault successfully unlocked - component will re-render
  };

  // Loading state
  if (isPending || statusLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // No session (should not happen due to proxy, but defensive)
  if (!session?.user) {
    return null;
  }

  return (
    <div className="container mx-auto py-8 px-4">
      {/* Unlock Vault Modal */}
      <UnlockVaultModal
        open={showUnlockModal}
        onOpenChange={setShowUnlockModal}
        onUnlock={handleVaultUnlocked}
      />

      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground mt-1">
            Welcome back, {session.user.name || session.user.email}
          </p>
        </div>
        <Button variant="outline" onClick={handleSignOut}>
          Sign out
        </Button>
      </div>

      {/* Incomplete Onboarding Banner (for users who skipped) */}
      {userStatus && !userStatus.hasSetMasterPassword && (
        <Alert className="mb-6">
          <Info className="h-4 w-4" />
          <AlertDescription className="flex items-center justify-between">
            <span>
              Complete your setup to secure your vault with a master password.
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push('/onboarding/master-password')}
            >
              Complete Setup
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Dashboard Content */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Getting Started</CardTitle>
            <CardDescription>Create your first vault</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Vaults help you organize your API keys by project or environment.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Invite Team</CardTitle>
            <CardDescription>Collaborate with your team</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Share secure access to your API keys with team members.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Security</CardTitle>
            <CardDescription>Your data is encrypted</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Client-side encryption ensures we never see your API keys.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
