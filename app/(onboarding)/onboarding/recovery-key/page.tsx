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
import { lockVault } from '@/lib/vault/session';
import { toast } from 'sonner';
import { Copy, Download, AlertTriangle, Loader2, Check } from 'lucide-react';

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

    setLoading(true);

    try {
      // Mark onboarding as complete
      const response = await fetch('/api/onboarding/complete', {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error('Failed to complete onboarding');
      }

      // Clear recovery key from sessionStorage (security)
      sessionStorage.removeItem('onboarding-recovery-key');

      // Lock vault to ensure unlock modal shows on dashboard
      lockVault();

      // Clear all onboarding data from sessionStorage
      if (session?.user?.id) {
        clearAllOnboardingData(session.user.id);
      }

      // Navigate to dashboard
      toast.success('Setup complete! Welcome to KeyVault.');
      router.push('/dashboard');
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
