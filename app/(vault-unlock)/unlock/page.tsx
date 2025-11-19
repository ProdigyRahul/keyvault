'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from '@/lib/auth-client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { setVaultUnlocked } from '@/lib/vault/session';
import { toast } from 'sonner';
import { Loader2, Lock, AlertCircle } from 'lucide-react';

// Web Worker response type
type KDFUnwrapResponse = {
  type: 'unwrapped';
  vaultKey: string;
  error?: string;
};

function UnlockPageContent() {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Sanitize redirectTo to prevent open redirect attacks
  const redirectToParam = searchParams.get('redirectTo');
  const redirectTo =
    redirectToParam &&
    redirectToParam.startsWith('/') &&
    !redirectToParam.startsWith('//') &&
    !redirectToParam.includes('://') // Block protocol-relative URLs
      ? redirectToParam
      : '/dashboard';

  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [lockoutRemaining, setLockoutRemaining] = useState(0);

  // Redirect if not authenticated
  useEffect(() => {
    if (!isPending && !session) {
      router.push('/sign-in');
    }
  }, [session, isPending, router]);

  // Countdown timer for lockout
  useEffect(() => {
    if (!locked || lockoutRemaining <= 0) return;
    const interval = setInterval(() => {
      setLockoutRemaining((prev) => {
        if (prev <= 1) {
          setLocked(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [locked, lockoutRemaining]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!password) {
      setError('Please enter your master password');
      return;
    }

    if (!session?.user?.id) {
      setError('User session not found. Please sign in again.');
      return;
    }

    setLoading(true);
    let isPasswordError = false;
    let isAlreadyLocked = false;

    try {
      // Get wrapped vault key from server
      const keyResponse = await fetch('/api/vault/get-wrapped-key');
      const keyData = await keyResponse.json();

      if (!keyResponse.ok) {
        if (keyResponse.status === 429) {
          isAlreadyLocked = true;
          setLocked(true);
          setLockoutRemaining(keyData.remainingSeconds || 300);
          setError('Account locked. Please wait before trying again.');
          return;
        }
        throw new Error(keyData.error || 'Failed to retrieve vault key');
      }

      // Spawn Web Worker to unwrap vault key
      const worker = new Worker('/kdf.worker.js');

      worker.postMessage({
        type: 'unwrap',
        password,
        userId: session.user.id,
        wrappedVaultKey: keyData.wrappedVaultKey,
        wrappedKeyIV: keyData.wrappedKeyIV,
        kdfSalt: keyData.kdfSalt,
        kdfIterations: keyData.kdfIterations,
      });

      // Wait for Web Worker response
      const response = await new Promise<KDFUnwrapResponse>((resolve, reject) => {
        worker.onmessage = (event: MessageEvent<KDFUnwrapResponse>) => {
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

        setTimeout(() => {
          worker.terminate();
          reject(new Error('Unlock timeout'));
        }, 30000);
      });

      // Success! Store vault key and salt in SessionStorage
      setVaultUnlocked(response.vaultKey, keyData.kdfSalt);

      // Fetch and unwrap all org vault keys
      try {
        const orgKeysResponse = await fetch('/api/users/me/crypto');
        if (orgKeysResponse.ok) {
          const orgKeysData = await orgKeysResponse.json();

          // Unwrap each org vault key and store in sessionStorage
          if (orgKeysData.orgKeys && Array.isArray(orgKeysData.orgKeys)) {
            const { unwrapOrgVaultKey } = await import('@/lib/organizations/crypto');

            for (const orgKey of orgKeysData.orgKeys) {
              try {
                const unwrappedOrgKey = await unwrapOrgVaultKey(
                  orgKey.wrappedVaultKey,
                  orgKey.wrappedKeyIV,
                  response.vaultKey,
                  session.user.id
                );

                sessionStorage.setItem(
                  `keyvault-org-vault-key-${orgKey.organizationId}`,
                  unwrappedOrgKey
                );
              } catch (orgError) {
                console.error(`Failed to unwrap org key for ${orgKey.organizationId}:`, orgError);
              }
            }
          }
        }
      } catch (orgKeysError) {
        console.error('Failed to fetch org keys:', orgKeysError);
        // Non-fatal - user can still proceed
      }

      // Notify server of successful unlock
      await fetch('/api/vault/unlock-success', { method: 'POST' });

      // Clear password input
      setPassword('');
      toast.success('Vault unlocked successfully');

      // Redirect to dashboard or original destination
      router.push(redirectTo);
    } catch (error) {
      console.error('Unlock error:', error);

      const errorMessage = error instanceof Error ? error.message : '';
      isPasswordError = errorMessage.includes('Incorrect password') ||
                        errorMessage.includes('corrupted') ||
                        errorMessage.includes('decrypt');

      if (isPasswordError && !isAlreadyLocked) {
        try {
          const failResponse = await fetch('/api/vault/unlock-failed', {
            method: 'POST',
          });

          if (failResponse.ok) {
            const failData = await failResponse.json();
            if (failData.locked) {
              setLocked(true);
              setLockoutRemaining(failData.remainingSeconds || 300);
              setError('Too many failed attempts. Account locked for 5 minutes.');
            } else {
              setError(
                `Incorrect password. ${failData.attemptsRemaining || 0} attempt(s) remaining.`
              );
            }
          } else {
            setError('Incorrect password. Please try again.');
          }
        } catch (failError) {
          console.error('Failed to record unlock attempt:', failError);
          setError('Incorrect password. Please try again.');
        }
      } else if (!isAlreadyLocked) {
        if (errorMessage.includes('timeout')) {
          setError('Unlock timed out. Please try again.');
        } else {
          setError('Failed to unlock vault. Please check your connection and try again.');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const formatLockoutTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Loading state
  if (isPending) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // No session (defensive)
  if (!session?.user) {
    return null;
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-background px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
            <Lock className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-2xl">Unlock Your Vault</CardTitle>
          <CardDescription>
            Enter your master password to access your secrets
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleUnlock} className="space-y-4">
            {/* Lockout Alert */}
            {locked && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  Account locked for {formatLockoutTime(lockoutRemaining)}. Please wait before trying again.
                </AlertDescription>
              </Alert>
            )}

            {/* Error Alert */}
            {error && !locked && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {/* Password Input */}
            <div className="space-y-2">
              <Label htmlFor="master-password">Master Password</Label>
              <PasswordInput
                id="master-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your master password"
                disabled={loading || locked}
                autoComplete="current-password"
                autoFocus
              />
            </div>

            <Button
              type="submit"
              disabled={loading || locked || !password}
              className="w-full"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Unlocking vault...
                </>
              ) : locked ? (
                `Locked (${formatLockoutTime(lockoutRemaining)})`
              ) : (
                'Unlock Vault'
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function UnlockPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <UnlockPageContent />
    </Suspense>
  );
}
