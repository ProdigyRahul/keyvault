/**
 * Unlock Vault Modal
 * Modal that prompts user to enter master password to unlock vault
 * Handles Web Worker decryption, failed attempts, and account lockout
 */

'use client';

import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { setVaultUnlocked } from '@/lib/vault/session';
import { toast } from 'sonner';
import { Loader2, Lock, AlertCircle } from 'lucide-react';
import { useSession } from '@/lib/auth-client';

interface UnlockVaultModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUnlock: () => void;
}

// Web Worker response type
type KDFUnwrapResponse = {
  type: 'unwrapped';
  vaultKey: string; // Base64 vault key
  error?: string;
};

export function UnlockVaultModal({ open, onOpenChange, onUnlock }: UnlockVaultModalProps) {
  const { data: session } = useSession();
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [lockoutRemaining, setLockoutRemaining] = useState(0);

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
          // Account already locked - don't call unlock-failed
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

        // Timeout after 30 seconds
        setTimeout(() => {
          worker.terminate();
          reject(new Error('Unlock timeout'));
        }, 30000);
      });

      // Success! Store vault key in SessionStorage
      setVaultUnlocked(response.vaultKey);

      // Notify server of successful unlock
      await fetch('/api/vault/unlock-success', { method: 'POST' });

      // Clear password input
      setPassword('');
      toast.success('Vault unlocked successfully');

      // Close modal and notify parent
      onOpenChange(false);
      onUnlock();
    } catch (error) {
      console.error('Unlock error:', error);

      // Determine if this is a password error (from worker) vs network/timeout error
      const errorMessage = error instanceof Error ? error.message : '';
      isPasswordError = errorMessage.includes('Incorrect password') ||
                        errorMessage.includes('corrupted') ||
                        errorMessage.includes('decrypt');

      // Only call unlock-failed for actual password failures, not network/timeout errors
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
        // Network error, timeout, or other non-password error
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5" />
            Unlock Vault
          </DialogTitle>
          <DialogDescription>
            Enter your master password to access your secrets
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleUnlock} className="space-y-4">
          {/* Lockout Alert */}
          {locked && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                Account locked for {formatLockoutTime(lockoutRemaining)}. Please wait before trying
                again.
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

          <DialogFooter>
            <Button type="submit" disabled={loading || locked || !password} className="w-full">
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
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
