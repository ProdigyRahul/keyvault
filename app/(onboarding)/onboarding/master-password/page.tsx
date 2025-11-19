/**
 * Onboarding Step 2: Master Password Setup
 * Critical security component - derives KEK via Web Worker
 */

'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { PasswordInput } from '@/components/ui/password-input';
import { PasswordStrengthMeter } from '@/components/onboarding/password-strength-meter';
import { setVaultUnlocked } from '@/lib/vault/session';
import { validatePassword } from '@/lib/crypto/utils';
import { toast } from 'sonner';
import { Info, Loader2 } from 'lucide-react';
import { useSession } from '@/lib/auth-client';

// Import Web Worker types
type KDFWrapResponse = {
  type: 'wrapped';
  vaultKey: string; // Plaintext vault key for immediate use
  wrappedVaultKey: string;
  wrappedKeyIV: string;
  kdfSalt: string;
  recoveryKey: string;
  recoveryKeyHash: string;
  wrappedVaultKeyByRecovery: string;
  wrappedKeyIVByRecovery: string;
  error?: string;
};

export default function MasterPasswordPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors([]);

    // Validate password
    const validation = validatePassword(password);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    // Check if passwords match
    if (password !== confirmPassword) {
      setErrors(['Passwords do not match']);
      return;
    }

    if (!session?.user?.id) {
      toast.error('User session not found. Please sign in again.');
      return;
    }

    setLoading(true);

    try {
      // Spawn Web Worker for key derivation (runs in separate thread)
      const worker = new Worker('/kdf.worker.js');

      worker.postMessage({
        type: 'derive-and-wrap',
        password,
        userId: session.user.id,
      });

      // Wait for Web Worker response
      const response = await new Promise<KDFWrapResponse>((resolve, reject) => {
        worker.onmessage = (event: MessageEvent<KDFWrapResponse>) => {
          worker.terminate();
          if (event.data.error) {
            reject(new Error(event.data.error));
          } else {
            resolve(event.data);
          }
        };

        worker.onerror = (error) => {
          worker.terminate();
          reject(error);
        };

        // Timeout after 30 seconds
        setTimeout(() => {
          worker.terminate();
          reject(new Error('Key derivation timeout'));
        }, 30000);
      });

      // Save encrypted materials to database
      const saveResponse = await fetch('/api/onboarding/setup-master-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wrappedVaultKey: response.wrappedVaultKey,
          wrappedKeyIV: response.wrappedKeyIV,
          kdfSalt: response.kdfSalt,
          kdfAlgorithm: 'PBKDF2-HMAC-SHA256',
          kdfIterations: 600000,
          recoveryKeyHash: response.recoveryKeyHash,
          wrappedVaultKeyByRecovery: response.wrappedVaultKeyByRecovery,
          wrappedKeyIVByRecovery: response.wrappedKeyIVByRecovery,
        }),
      });

      if (!saveResponse.ok) {
        throw new Error('Failed to save vault key');
      }

      const result = await saveResponse.json();

      if (result.alreadySet) {
        // Master password is already configured; don't surface a fresh (unused) recovery key
        toast.success('Your master password is already set.');
        router.push('/dashboard');
        return;
      }

      // Store recovery key in sessionStorage to display in next step
      sessionStorage.setItem('onboarding-recovery-key', response.recoveryKey);

      // Store plaintext vault key and salt in sessionStorage for onboarding completion
      setVaultUnlocked(response.vaultKey, response.kdfSalt);

      // Navigate to Step 3: Recovery Key Display
      router.push('/onboarding/recovery-key');
    } catch (error) {
      console.error('Master password setup error:', error);
      toast.error(
        error instanceof Error ? error.message : 'Failed to set up master password. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    router.push('/onboarding/profile');
  };

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Set Master Password
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Info className="h-4 w-4 text-muted-foreground cursor-help" />
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                <p>
                  Your master password encrypts your vault locally. We never see it. Choose a
                  strong, unique password you&apos;ll remember.
                </p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </CardTitle>
        <CardDescription>
          This password encrypts your vault. We never see it or store it.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <CardContent className="space-y-3">
          {/* Master Password */}
          <div className="space-y-2">
            <Label htmlFor="password">Master Password</Label>
            <PasswordInput
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter a strong password"
              disabled={loading}
              autoComplete="new-password"
            />
            <PasswordStrengthMeter password={password} />
          </div>

          {/* Confirm Password */}
          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirm Master Password</Label>
            <PasswordInput
              id="confirmPassword"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              disabled={loading}
              autoComplete="new-password"
            />
          </div>

          {/* Validation Errors */}
          {errors.length > 0 && (
            <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              <ul className="list-disc list-inside space-y-1">
                {errors.map((error, index) => (
                  <li key={index}>{error}</li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>

        <CardFooter className="flex justify-between">
          <Button type="button" variant="ghost" onClick={handleBack} disabled={loading}>
            Back
          </Button>
          <Button type="submit" disabled={loading || !password || !confirmPassword}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Encrypting vault...
              </>
            ) : (
              'Continue'
            )}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
