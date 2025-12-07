'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useSession, signOut } from '@/lib/auth-client';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { setVaultUnlocked, lockVault } from '@/lib/vault/session';
import { toast } from 'sonner';
import { Loader2, Lock, AlertCircle, Eye, EyeOff, LogOut } from 'lucide-react';
import { ThemeToggle } from '@/components/theme-toggle';
import { AnimatedSpotlight } from '@/components/auth/spotlight';
import { GlassInputWrapper } from '@/components/auth/glass-input-wrapper';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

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
  const [showPassword, setShowPassword] = useState(false);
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

  // User info for avatar dropdown
  const user = session?.user;
  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : user?.email?.slice(0, 2).toUpperCase() || 'U';

  // Sign out handler
  const handleSignOut = async () => {
    lockVault();
    try {
      await signOut();
    } catch (error) {
      console.error('Failed to sign out:', error);
    } finally {
      router.push('/sign-in');
    }
  };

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
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  // No session (defensive)
  if (!session?.user) {
    return null;
  }

  return (
    <div className="min-h-dvh flex flex-col md:flex-row font-sans w-full overflow-hidden bg-background text-foreground">
      {/* Left column: Unlock content (50%) */}
      <section className="flex-1 flex items-center justify-center p-6 md:p-8 relative z-10 min-h-dvh md:min-h-0">
        {/* Top bar - Theme toggle and user dropdown */}
        <div className="absolute top-4 right-4 z-50 flex items-center gap-3">
          <ThemeToggle />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background">
                <Avatar className="h-8 w-8 border-2 border-primary/20 hover:border-primary/50 transition-colors">
                  <AvatarImage src={user?.image || ''} alt={user?.name || ''} />
                  <AvatarFallback className="bg-primary/10 text-primary font-medium text-xs">
                    {initials}
                  </AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium">{user?.name || 'User'}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {user?.email}
                  </p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleSignOut}
                className="cursor-pointer text-destructive focus:text-destructive focus:bg-destructive/10"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="w-full max-w-md">
          <div className="flex flex-col gap-6">
            {/* Icon and Heading */}
            <div className="animate-element animate-delay-100">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 mb-6">
                <Lock className="h-7 w-7 text-primary" />
              </div>
              <h1 className="text-4xl md:text-5xl font-serif font-semibold leading-tight tracking-tight">
                Unlock Your Vault
              </h1>
              <p className="mt-2 text-muted-foreground">
                Enter your master password to access your secrets.
              </p>
            </div>

            {/* Alerts */}
            {locked && (
              <div className="animate-element animate-delay-200">
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    Account locked for {formatLockoutTime(lockoutRemaining)}. Please wait before trying again.
                  </AlertDescription>
                </Alert>
              </div>
            )}

            {error && !locked && (
              <div className="animate-element animate-delay-200">
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              </div>
            )}

            {/* Form */}
            <form className="space-y-5" onSubmit={handleUnlock}>
              {/* Password field */}
              <div className="animate-element animate-delay-200">
                <label htmlFor="master-password" className="text-sm font-medium text-muted-foreground ml-1 mb-1.5 block">
                  Master Password
                </label>
                <GlassInputWrapper>
                  <div className="relative">
                    <input
                      id="master-password"
                      name="master-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Enter your master password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-transparent text-sm p-4 pr-12 rounded-2xl focus:outline-none placeholder:text-muted-foreground/50"
                      disabled={loading || locked}
                      autoComplete="current-password"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-3 flex items-center p-2"
                      disabled={loading || locked}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? (
                        <EyeOff className="w-5 h-5 text-muted-foreground hover:text-foreground transition-colors" />
                      ) : (
                        <Eye className="w-5 h-5 text-muted-foreground hover:text-foreground transition-colors" />
                      )}
                    </button>
                  </div>
                </GlassInputWrapper>
              </div>

              {/* Unlock button */}
              <button
                type="submit"
                disabled={loading || locked || !password}
                className="animate-element animate-delay-300 w-full rounded-2xl bg-primary py-4 font-medium text-primary-foreground hover:bg-primary/90 transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
              >
                {loading ? (
                  <span className="flex items-center justify-center">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Unlocking vault...
                  </span>
                ) : locked ? (
                  `Locked (${formatLockoutTime(lockoutRemaining)})`
                ) : (
                  'Unlock Vault'
                )}
              </button>
            </form>

            {/* Forgot password link */}
            <div className="animate-element animate-delay-400 text-center">
              <Link
                href="/recover-account"
                className="text-sm text-muted-foreground hover:text-primary transition-colors"
              >
                Forgot your master password?
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Right column: Animated Spotlight (50%) - hidden on mobile */}
      <section className="hidden md:flex flex-1 relative p-4 overflow-hidden">
        <div className="animate-slide-right animate-delay-300 w-full h-full">
          <AnimatedSpotlight />
        </div>
      </section>
    </div>
  );
}

export default function UnlockPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen bg-background">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      }
    >
      <UnlockPageContent />
    </Suspense>
  );
}
