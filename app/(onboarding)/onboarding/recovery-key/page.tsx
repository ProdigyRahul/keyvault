/**
 * Onboarding Step 3: Recovery Key Display
 * User's ONLY chance to save their recovery key
 */

'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/lib/auth-client';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { downloadRecoveryKey } from '@/lib/crypto/utils';
import { clearAllOnboardingData } from '@/lib/onboarding/storage';
import { lockVault, getVaultSalt } from '@/lib/vault/session';
import { toast } from 'sonner';
import { Copy, Download, AlertTriangle, Loader2, Check } from 'lucide-react';
import { generateOrgVaultKey } from '@/lib/organizations/crypto';
import { generateProjectVaultKey } from '@/lib/projects/crypto';
import { createId } from '@paralleldrive/cuid2';

export default function RecoveryKeyPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Retrieve recovery key from sessionStorage (set in previous step)
    const key = sessionStorage.getItem('onboarding-recovery-key');
    if (!key) {
      // No recovery key found - redirect back to master password step
      toast.error('Recovery key not found. Please set up your master password again.');
      router.push('/onboarding/master-password');
      return;
    }
    setRecoveryKey(key);
  }, [router]);

  const handleCopy = async () => {
    if (!recoveryKey) return;

    try {
      // Try modern Clipboard API first
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(recoveryKey);
        toast.success('Recovery key copied to clipboard');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        return;
      }

      // Fallback to legacy method for older browsers or when Clipboard API is blocked
      const textArea = document.createElement('textarea');
      textArea.value = recoveryKey;
      textArea.style.position = 'fixed';
      textArea.style.left = '-999999px';
      textArea.style.top = '0';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();

      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);

      if (successful) {
        toast.success('Recovery key copied to clipboard');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } else {
        throw new Error('Copy command failed');
      }
    } catch (error) {
      console.error('Clipboard copy failed:', error);
      toast.error(
        error instanceof Error ? `Failed to copy: ${error.message}` : 'Failed to copy recovery key. Please copy manually.'
      );
    }
  };

  const handleDownload = () => {
    if (!recoveryKey) return;
    downloadRecoveryKey(recoveryKey);
    toast.success('Recovery key downloaded');
  };

  const handleComplete = async () => {
    if (!confirmed) {
      toast.error('Please confirm that you have saved your recovery key');
      return;
    }

    if (!session?.user?.id) {
      toast.error('User session not found');
      return;
    }

    setLoading(true);

    try {
      // Mark onboarding as complete
      const response = await fetch('/api/onboarding/complete', {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error('Failed to complete onboarding');
      }

      // Get personal vault key from sessionStorage (still available before locking)
      const personalVaultKey = sessionStorage.getItem("keyvault-vault-key");

      if (!personalVaultKey) {
        throw new Error('Personal vault key not found');
      }

      // Generate org vault key for default organization
      const { orgVaultKey, wrappedOrgVaultKey, wrappedOrgVaultKeyIV } =
        await generateOrgVaultKey(personalVaultKey, session.user.id);

      // Generate KDF salt for this org
      const kdfSalt = btoa(
        String.fromCharCode(
          ...crypto.getRandomValues(new Uint8Array(16))
        )
      );

      // Create default organization
      const createOrgResponse = await fetch('/api/organizations/create-default', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wrappedOrgVaultKey,
          wrappedOrgVaultKeyIV,
          kdfSalt,
        }),
      });

      if (!createOrgResponse.ok) {
        throw new Error('Failed to create default organization');
      }

      const orgData = await createOrgResponse.json();

      // Store org vault key in sessionStorage for immediate use
      if (orgData.organization?.id) {
        sessionStorage.setItem(
          `keyvault-org-vault-key-${orgData.organization.id}`,
          orgVaultKey
        );

        // Create "My First Project" with Development environment
        try {
          const projectId = createId();
          // Use personal vault key (modern 2-layer architecture)
          if (!personalVaultKey) {
            throw new Error("Personal vault key not found in session");
          }
          const { wrappedProjectVaultKey, wrappedProjectVaultKeyIV } =
            await generateProjectVaultKey(
              personalVaultKey,
              session.user.id,
              projectId
            );

          const createProjectResponse = await fetch('/api/projects', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: projectId,
              organizationId: orgData.organization.id,
              name: 'My First Project',
              description: 'Your default project to get started',
              environments: [{ name: 'Development', color: '#3b82f6' }],
              wrappedProjectVaultKey,
              wrappedProjectVaultKeyIV,
              kdfSalt: getVaultSalt(), // Add for server validation
            }),
          });

          if (!createProjectResponse.ok) {
            const errorData = await createProjectResponse.json();
            console.error('Failed to create default project:', errorData);
            toast.warning('Could not create default project. You can create one from the Projects page.');
          } else {
            toast.success('Default project "My First Project" created!');
          }
        } catch (projectError) {
          console.error('Error creating default project:', projectError);
          toast.warning('Failed to create default project. You can create one manually.');
        }
      }

      // Clear recovery key from sessionStorage (security)
      sessionStorage.removeItem('onboarding-recovery-key');

      // Clear all onboarding data from sessionStorage
      clearAllOnboardingData(session.user.id);

      // Lock vault BEFORE navigation (security)
      lockVault();

      // Navigate to unlock page with redirect to dashboard
      toast.success('Setup complete! Please unlock your vault to continue.');
      router.push('/unlock?redirectTo=/dashboard');
    } catch (error) {
      console.error('Complete onboarding error:', error);
      toast.error('Failed to complete setup. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    router.push('/onboarding/master-password');
  };

  if (!recoveryKey) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Save Your Recovery Key</CardTitle>
        <CardDescription>
          This is your ONLY chance to save this key. Store it somewhere safe.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Warning Alert */}
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            <strong>Critical:</strong> If you forget your master password AND lose this recovery
            key, your vault cannot be recovered. We cannot help you.
          </AlertDescription>
        </Alert>

        {/* Recovery Key Display */}
        <div className="rounded-md bg-muted p-4">
          <p className="text-xs text-muted-foreground mb-2">Your Recovery Key:</p>
          <p className="text-2xl font-mono font-bold break-all select-all">{recoveryKey}</p>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleCopy} className="flex-1">
            {copied ? (
              <>
                <Check className="mr-2 h-4 w-4" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="mr-2 h-4 w-4" />
                Copy
              </>
            )}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleDownload} className="flex-1">
            <Download className="mr-2 h-4 w-4" />
            Download
          </Button>
        </div>

        {/* Storage Recommendations */}
        <div className="rounded-md bg-muted p-3 text-sm">
          <p className="font-medium mb-2">Where to store your recovery key:</p>
          <ul className="list-disc list-inside space-y-1 text-xs text-muted-foreground">
            <li>Password manager (1Password, Bitwarden, etc.)</li>
            <li>Encrypted USB drive in a safe location</li>
            <li>Physical safe or safety deposit box</li>
            <li>Multiple secure locations (recommended)</li>
          </ul>
        </div>

        {/* Confirmation Checkbox */}
        <div className="flex items-start space-x-2 pt-4">
          <Checkbox
            id="confirmed"
            checked={confirmed}
            onCheckedChange={(checked) => setConfirmed(checked === true)}
          />
          <label
            htmlFor="confirmed"
            className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
          >
            I have saved my recovery key in a secure location and understand that I cannot recover
            my vault without it
          </label>
        </div>
      </CardContent>

      <CardFooter className="flex justify-between">
        <Button type="button" variant="ghost" onClick={handleBack} disabled={loading}>
          Back
        </Button>
        <Button onClick={handleComplete} disabled={!confirmed || loading}>
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Completing setup...
            </>
          ) : (
            'Complete Setup'
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}
