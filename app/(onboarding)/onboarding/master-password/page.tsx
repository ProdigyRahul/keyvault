/**
 * Onboarding Step 3: Master Password Setup
 * Critical security component - derives KEK via Web Worker
 */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordStrengthMeter } from "@/components/onboarding/password-strength-meter";
import { setVaultUnlocked } from "@/lib/vault/session";
import { validatePassword } from "@/lib/crypto/utils";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { useSession } from "@/lib/auth-client";

type KDFWrapResponse = {
  type: "wrapped";
  vaultKey: string;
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
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors([]);

    const validation = validatePassword(password);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    if (password !== confirmPassword) {
      setErrors(["Passwords do not match"]);
      return;
    }

    if (!session?.user?.id) {
      toast.error("User session not found. Please sign in again.");
      return;
    }

    setLoading(true);

    try {
      const worker = new Worker("/kdf.worker.js");
      worker.postMessage({ type: "derive-and-wrap", password, userId: session.user.id });

      const response = await new Promise<KDFWrapResponse>((resolve, reject) => {
        worker.onmessage = (event: MessageEvent<KDFWrapResponse>) => {
          worker.terminate();
          if (event.data.error) reject(new Error(event.data.error));
          else resolve(event.data);
        };
        worker.onerror = (error) => { worker.terminate(); reject(error); };
        setTimeout(() => { worker.terminate(); reject(new Error("Key derivation timeout")); }, 30000);
      });

      const saveResponse = await fetch("/api/onboarding/setup-master-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wrappedVaultKey: response.wrappedVaultKey,
          wrappedKeyIV: response.wrappedKeyIV,
          kdfSalt: response.kdfSalt,
          kdfAlgorithm: "PBKDF2-HMAC-SHA256",
          kdfIterations: 600000,
          recoveryKeyHash: response.recoveryKeyHash,
          wrappedVaultKeyByRecovery: response.wrappedVaultKeyByRecovery,
          wrappedKeyIVByRecovery: response.wrappedKeyIVByRecovery,
        }),
      });

      if (!saveResponse.ok) throw new Error("Failed to save vault key");

      const result = await saveResponse.json();
      if (result.alreadySet) {
        toast.success("Your master password is already set.");
        router.push("/dashboard");
        return;
      }

      sessionStorage.setItem("onboarding-recovery-key", response.recoveryKey);
      setVaultUnlocked(response.vaultKey, response.kdfSalt);
      router.push("/onboarding/recovery-key");
    } catch (error) {
      console.error("Master password setup error:", error);
      toast.error(error instanceof Error ? error.message : "Failed to set up master password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <div>
        <h1 className="text-4xl md:text-5xl font-serif font-semibold leading-tight tracking-tight">
          Master Password
        </h1>
        <p className="mt-2 text-muted-foreground">
          This password encrypts your vault. We never see it or store it.
        </p>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label className="text-sm font-medium">Master Password</Label>
          <PasswordInput
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter a strong password"
            disabled={loading}
            autoComplete="new-password"
            className="rounded-xl"
          />
          <PasswordStrengthMeter password={password} />
        </div>

        <div className="space-y-2">
          <Label className="text-sm font-medium">Confirm Password</Label>
          <PasswordInput
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter your password"
            disabled={loading}
            autoComplete="new-password"
            className="rounded-xl"
          />
        </div>

        {errors.length > 0 && (
          <div className="rounded-xl bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
            <ul className="list-disc list-inside space-y-1">
              {errors.map((error, index) => (
                <li key={index}>{error}</li>
              ))}
            </ul>
          </div>
        )}

        <Button
          type="submit"
          disabled={loading || !password || !confirmPassword}
          className="w-full rounded-2xl py-6 font-medium text-base shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
        >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Encrypting vault...
            </>
          ) : (
            "Continue"
          )}
        </Button>
      </form>
    </div>
  );
}
