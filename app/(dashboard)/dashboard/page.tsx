/**
 * Dashboard Page
 * Main dashboard (onboarding check handled by layout)
 */

'use client';

import { useSession, signOut } from '@/lib/auth-client';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { clearAllOnboardingDataGlobal } from '@/lib/onboarding/storage';

export default function DashboardPage() {
  const { data: session } = useSession();
  const router = useRouter();

  const handleSignOut = async () => {
    // Clear all onboarding data from sessionStorage
    clearAllOnboardingDataGlobal();

    await signOut();
    router.push('/sign-in');
  };

  // Extract first name from full name
  const getFirstName = (fullName: string | undefined) => {
    if (!fullName) return null;
    return fullName.split(' ')[0];
  };

  // Get display name (first name or email username)
  const getDisplayName = () => {
    const firstName = getFirstName(session?.user?.name);
    if (firstName) return firstName;
    
    // Fallback to email username if no name
    const email = session?.user?.email;
    if (email) {
      const username = email.split('@')[0];
      // Capitalize first letter
      return username.charAt(0).toUpperCase() + username.slice(1);
    }
    
    return 'there';
  };

  // No session (should not happen due to layout, but defensive)
  if (!session?.user) {
    return null;
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">
            Welcome back, {getDisplayName()}
          </h1>
          <p className="text-muted-foreground mt-1">
            Here's what's happening with your secrets
          </p>
        </div>
        <Button variant="outline" onClick={handleSignOut}>
          Sign out
        </Button>
      </div>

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
