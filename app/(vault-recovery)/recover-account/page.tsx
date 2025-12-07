/**
 * Account Recovery Page
 * Two tabs: Use Recovery Key, Contact Support
 *
 * Flow:
 * 1. User enters 6-word recovery key
 * 2. Server validates against stored hash
 * 3. If valid, decrypt vault key using recovery key
 * 4. User must set new master password
 * 5. Re-wrap vault key with new password
 */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useSession } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordStrengthMeter } from "@/components/onboarding/password-strength-meter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { validatePassword } from "@/lib/crypto/utils";
import { toast } from "sonner";
import {
  Loader2,
  Key,
  MessageSquare,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  LogOut,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth-client";
import { lockVault } from "@/lib/vault/session";
import { ThemeToggle } from "@/components/theme-toggle";
import { AnimatedSpotlight } from "@/components/auth/spotlight";

// KDF Worker response types
type KDFUnwrapResponse = {
  type: "unwrapped";
  vaultKey: string;
  error?: string;
};

type KDFRewrapResponse = {
  type: "rewrapped";
  wrappedVaultKey: string;
  wrappedKeyIV: string;
  kdfSalt: string;
  error?: string;
};

type RecoveryStep = "enter-key" | "set-password" | "success";

export default function RecoverAccountPage() {
  const router = useRouter();
  const { data: session, isPending } = useSession();

  // Recovery key step
  const [recoveryKey, setRecoveryKey] = useState("");
  const [validatingKey, setValidatingKey] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(null);

  // Decrypted vault key (after successful validation)
  const [decryptedVaultKey, setDecryptedVaultKey] = useState<string | null>(null);

  // Password reset step
  const [currentStep, setCurrentStep] = useState<RecoveryStep>("enter-key");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<string[]>([]);
  const [resettingPassword, setResettingPassword] = useState(false);

  // Contact support form
  const [supportMessage, setSupportMessage] = useState("");
  const [submittingSupport, setSubmittingSupport] = useState(false);
  const [supportSubmitted, setSupportSubmitted] = useState(false);

  // Compute user initials for avatar
  const initials = session?.user?.name
    ?.split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "?";

  // Handle sign out
  const handleSignOut = async () => {
    lockVault();
    await signOut();
  };

  // Redirect if not authenticated
  if (!isPending && !session) {
    router.push("/sign-in");
    return null;
  }

  // Validate recovery key
  const handleValidateRecoveryKey = async () => {
    setKeyError(null);
    setAttemptsRemaining(null);

    // Normalize: uppercase, trim, ensure proper format with dashes
    const normalizedKey = recoveryKey
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "-") // Replace spaces with dashes
      .replace(/-+/g, "-"); // Remove duplicate dashes

    // Basic validation: should be 6 words separated by dashes
    const words = normalizedKey.split("-").filter(Boolean);
    if (words.length !== 6) {
      setKeyError("Recovery key must be exactly 6 words (e.g., ALPHA-BRAVO-CHARLIE-DELTA-ECHO-FOXTROT)");
      return;
    }

    setValidatingKey(true);

    try {
      const response = await fetch("/api/vault/validate-recovery-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recoveryKey: normalizedKey }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 429) {
          setKeyError(data.error || "Account locked. Please try again later.");
          return;
        }
        setKeyError(data.error || "Failed to validate recovery key");
        if (data.attemptsRemaining !== undefined) {
          setAttemptsRemaining(data.attemptsRemaining);
        }
        return;
      }

      if (!data.valid) {
        setKeyError("Invalid recovery key");
        if (data.attemptsRemaining !== undefined) {
          setAttemptsRemaining(data.attemptsRemaining);
        }
        return;
      }

      // Valid! Decrypt vault key using recovery key
      const worker = new Worker("/kdf.worker.js");
      worker.postMessage({
        type: "unwrap",
        password: normalizedKey, // Recovery key acts as password
        userId: session?.user?.id,
        wrappedVaultKey: data.wrappedVaultKeyByRecovery,
        wrappedKeyIV: data.wrappedKeyIVByRecovery,
        kdfSalt: data.kdfSalt,
        kdfIterations: data.kdfIterations,
      });

      const unwrapResponse = await new Promise<KDFUnwrapResponse>((resolve, reject) => {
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
          reject(new Error("Decryption timeout"));
        }, 30000);
      });

      setDecryptedVaultKey(unwrapResponse.vaultKey);
      setCurrentStep("set-password");
      toast.success("Recovery key verified! Now set your new master password.");
    } catch (error) {
      console.error("Recovery validation error:", error);
      setKeyError(error instanceof Error ? error.message : "Failed to validate recovery key");
    } finally {
      setValidatingKey(false);
    }
  };

  // Set new master password
  const handleSetNewPassword = async () => {
    setPasswordErrors([]);

    const validation = validatePassword(newPassword);
    if (!validation.valid) {
      setPasswordErrors(validation.errors);
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordErrors(["Passwords do not match"]);
      return;
    }

    if (!decryptedVaultKey || !session?.user?.id) {
      toast.error("Session error. Please try again.");
      return;
    }

    setResettingPassword(true);

    try {
      // Re-wrap vault key with new password
      const worker = new Worker("/kdf.worker.js");
      worker.postMessage({
        type: "rewrap",
        vaultKey: decryptedVaultKey,
        newPassword,
        userId: session.user.id,
      });

      const rewrapResponse = await new Promise<KDFRewrapResponse>((resolve, reject) => {
        worker.onmessage = (event: MessageEvent<KDFRewrapResponse>) => {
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
          reject(new Error("Re-encryption timeout"));
        }, 30000);
      });

      // Save new wrapped materials to server
      const saveResponse = await fetch("/api/vault/reset-master-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wrappedVaultKey: rewrapResponse.wrappedVaultKey,
          wrappedKeyIV: rewrapResponse.wrappedKeyIV,
          kdfSalt: rewrapResponse.kdfSalt,
          kdfIterations: 600000,
        }),
      });

      if (!saveResponse.ok) {
        const errorData = await saveResponse.json();
        throw new Error(errorData.error || "Failed to save new password");
      }

      setCurrentStep("success");
      toast.success("Master password reset successfully!");
    } catch (error) {
      console.error("Password reset error:", error);
      toast.error(error instanceof Error ? error.message : "Failed to reset password");
    } finally {
      setResettingPassword(false);
    }
  };

  // Submit contact support
  const handleSubmitSupport = async () => {
    if (!supportMessage.trim()) {
      toast.error("Please enter a message");
      return;
    }

    setSubmittingSupport(true);

    try {
      // In a real app, this would send to your support system
      // For now, we'll just simulate success
      await new Promise((resolve) => setTimeout(resolve, 1000));

      setSupportSubmitted(true);
      toast.success("Support request submitted. We'll be in touch soon.");
    } catch (error) {
      console.error("Support submission error:", error);
      toast.error("Failed to submit support request");
    } finally {
      setSubmittingSupport(false);
    }
  };

  // Top bar component - EXACT SAME AS UNLOCK PAGE
  const TopBar = () => (
    <div className="absolute top-4 right-4 z-50 flex items-center gap-3">
      <ThemeToggle />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background">
            <Avatar className="h-8 w-8 border-2 border-primary/20 hover:border-primary/50 transition-colors">
              <AvatarImage src={session?.user?.image || ""} alt={session?.user?.name || ""} />
              <AvatarFallback className="bg-primary/10 text-primary font-medium text-xs">
                {initials}
              </AvatarFallback>
            </Avatar>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56 rounded-xl">
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col space-y-1">
              <p className="text-sm font-medium">{session?.user?.name || "User"}</p>
              <p className="text-xs text-muted-foreground truncate">{session?.user?.email}</p>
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
  );

  // Loading state
  if (isPending) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  // Success step
  if (currentStep === "success") {
    return (
      <div className="min-h-dvh flex flex-col md:flex-row font-sans w-full overflow-hidden bg-background text-foreground">
        <section className="flex-1 flex items-center justify-center p-6 md:p-8 relative z-10 min-h-dvh md:min-h-0">
          <TopBar />
          <div className="w-full max-w-md">
            <div className="flex flex-col gap-6">
              <div className="flex flex-col items-center text-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-500/10">
                  <CheckCircle2 className="h-8 w-8 text-green-500" />
                </div>
                <div>
                  <h1 className="text-3xl md:text-4xl font-serif font-semibold leading-tight tracking-tight">
                    Password Reset Complete
                  </h1>
                  <p className="mt-2 text-muted-foreground">
                    Your master password has been successfully reset.
                  </p>
                </div>
              </div>

              <Button
                onClick={() => router.push("/unlock")}
                className="w-full rounded-2xl py-6 font-medium text-base shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                Go to Unlock
              </Button>
            </div>
          </div>
        </section>

        <section className="hidden md:flex flex-1 relative p-4 overflow-hidden">
          <div className="animate-slide-right animate-delay-300 w-full h-full">
            <AnimatedSpotlight />
          </div>
        </section>
      </div>
    );
  }

  // Set new password step
  if (currentStep === "set-password") {
    return (
      <div className="min-h-dvh flex flex-col md:flex-row font-sans w-full overflow-hidden bg-background text-foreground">
        <section className="flex-1 flex items-center justify-center p-6 md:p-8 relative z-10 min-h-dvh md:min-h-0">
          <TopBar />
          <div className="w-full max-w-md">
            <div className="flex flex-col gap-6">
              <div>
                <h1 className="text-3xl md:text-4xl font-serif font-semibold leading-tight tracking-tight">
                  Set New Password
                </h1>
                <p className="mt-2 text-muted-foreground">
                  Create a new master password for your vault.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSetNewPassword();
                }}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label className="text-sm font-medium">New Master Password</Label>
                  <PasswordInput
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter a strong password"
                    disabled={resettingPassword}
                    autoComplete="new-password"
                    className="rounded-xl"
                  />
                  <PasswordStrengthMeter password={newPassword} />
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-medium">Confirm Password</Label>
                  <PasswordInput
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    disabled={resettingPassword}
                    autoComplete="new-password"
                    className="rounded-xl"
                  />
                </div>

                {passwordErrors.length > 0 && (
                  <div className="rounded-xl bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
                    <ul className="list-disc list-inside space-y-1">
                      {passwordErrors.map((error, index) => (
                        <li key={index}>{error}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={resettingPassword || !newPassword || !confirmPassword}
                  className="w-full rounded-2xl py-6 font-medium text-base shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
                >
                  {resettingPassword ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Resetting password...
                    </>
                  ) : (
                    "Reset Password"
                  )}
                </Button>
              </form>
            </div>
          </div>
        </section>

        <section className="hidden md:flex flex-1 relative p-4 overflow-hidden">
          <div className="animate-slide-right animate-delay-300 w-full h-full">
            <AnimatedSpotlight />
          </div>
        </section>
      </div>
    );
  }

  // Main recovery page with tabs
  return (
    <div className="min-h-dvh flex flex-col md:flex-row font-sans w-full overflow-hidden bg-background text-foreground">
      {/* Left column: Recovery content (50%) */}
      <section className="flex-1 flex items-center justify-center p-6 md:p-8 relative z-10 min-h-dvh md:min-h-0">
        <TopBar />
        <div className="w-full max-w-md">
          <div className="flex flex-col gap-6">
            {/* Back link */}
            <Link
              href="/unlock"
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to unlock
            </Link>

      {/* Heading */}
      <div>
        <h1 className="text-3xl md:text-4xl font-serif font-semibold leading-tight tracking-tight">
          Account Recovery
        </h1>
        <p className="mt-2 text-muted-foreground">
          Recover access to your vault using your recovery key.
        </p>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="recovery-key" className="w-full">
        <TabsList className="grid w-full grid-cols-2 rounded-xl h-11">
          <TabsTrigger value="recovery-key" className="rounded-lg gap-2">
            <Key className="h-4 w-4" />
            Recovery Key
          </TabsTrigger>
          <TabsTrigger value="contact-support" className="rounded-lg gap-2">
            <MessageSquare className="h-4 w-4" />
            Contact Support
          </TabsTrigger>
        </TabsList>

        {/* Recovery Key Tab */}
        <TabsContent value="recovery-key" className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label className="text-sm font-medium">Enter Your Recovery Key</Label>
            <Textarea
              value={recoveryKey}
              onChange={(e) => setRecoveryKey(e.target.value)}
              placeholder="ALPHA-BRAVO-CHARLIE-DELTA-ECHO-FOXTROT"
              disabled={validatingKey}
              className="rounded-xl font-mono uppercase resize-none h-24"
            />
            <p className="text-xs text-muted-foreground">
              Enter the 6-word recovery key you saved during setup. Words should be separated by dashes.
            </p>
          </div>

          {keyError && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                {keyError}
                {attemptsRemaining !== null && attemptsRemaining > 0 && (
                  <span className="block mt-1 font-medium">
                    {attemptsRemaining} attempt(s) remaining
                  </span>
                )}
              </AlertDescription>
            </Alert>
          )}

          <Button
            onClick={handleValidateRecoveryKey}
            disabled={validatingKey || !recoveryKey.trim()}
            className="w-full rounded-2xl py-6 font-medium text-base shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
          >
            {validatingKey ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Validating...
              </>
            ) : (
              "Verify Recovery Key"
            )}
          </Button>
        </TabsContent>

        {/* Contact Support Tab */}
        <TabsContent value="contact-support" className="space-y-4 mt-4">
          {supportSubmitted ? (
            <div className="flex flex-col items-center text-center gap-4 py-6">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-green-500/10">
                <CheckCircle2 className="h-7 w-7 text-green-500" />
              </div>
              <div>
                <p className="font-medium">Request Submitted</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Our team will review your request and contact you at {session?.user?.email}
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Warning */}
              <div className="rounded-xl bg-destructive/10 border border-destructive/20 p-4">
                <div className="flex gap-3">
                  <AlertTriangle className="h-5 w-5 text-destructive shrink-0" />
                  <div>
                    <p className="font-medium text-destructive text-sm">Important</p>
                    <p className="text-sm text-destructive/80 mt-1">
                      Without your recovery key, your vault data cannot be recovered. This is by design for your security. Contact support can only help with account options, not data recovery.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium">Your Email</Label>
                <div className="rounded-xl bg-muted/50 border border-border p-3 text-sm">
                  {session?.user?.email}
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium">Describe Your Issue</Label>
                <Textarea
                  value={supportMessage}
                  onChange={(e) => setSupportMessage(e.target.value)}
                  placeholder="Please describe your situation and how we can help..."
                  disabled={submittingSupport}
                  className="rounded-xl resize-none h-32"
                />
              </div>

              <Button
                onClick={handleSubmitSupport}
                disabled={submittingSupport || !supportMessage.trim()}
                className="w-full rounded-2xl py-6 font-medium text-base shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                {submittingSupport ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  "Submit Support Request"
                )}
              </Button>
            </>
          )}
            </TabsContent>
          </Tabs>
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
