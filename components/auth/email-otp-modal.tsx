"use client";

import * as React from "react";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { OTPInput } from "./otp-input";
import { emailOtp, authClient } from "@/lib/auth-client";

interface EmailOTPModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type?: "sign-in" | "sign-up";
}

export function EmailOTPModal({ open, onOpenChange, type = "sign-in" }: EmailOTPModalProps) {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  // Reset state when modal closes
  useEffect(() => {
    if (!open) {
      setStep("email");
      setEmail("");
      setOtp("");
      setError("");
      setResendTimer(0);
    }
  }, [open]);

  // Countdown timer for resend
  useEffect(() => {
    if (resendTimer > 0) {
      const timer = setTimeout(() => setResendTimer(resendTimer - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendTimer]);

  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      // Use Better Auth emailOtp client method
      const { data, error } = await emailOtp.sendVerificationOtp({
        email,
        type: "sign-in",
      });

      if (error) {
        throw new Error(error.message || "Failed to send OTP");
      }

      setStep("otp");
      setResendTimer(60); // 60 second cooldown
    } catch (err: any) {
      setError(err?.message || "Failed to send code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async () => {
    if (otp.length !== 6) {
      setError("Please enter a complete 6-digit code");
      return;
    }

    setError("");
    setLoading(true);

    try {
      // Use Better Auth signIn.emailOtp to verify and sign in
      const { data, error } = await authClient.signIn.emailOtp({
        email,
        otp,
      });

      if (error) {
        throw new Error(error.message || "Invalid code");
      }

      onOpenChange(false);
      router.push("/dashboard");
      router.refresh();
    } catch (err: any) {
      setError(err?.message || "Invalid code. Please try again.");
      setOtp("");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0) return;

    setError("");
    setLoading(true);
    setOtp("");

    try {
      // Use Better Auth emailOtp client method
      const { data, error } = await emailOtp.sendVerificationOtp({
        email,
        type: "sign-in",
      });

      if (error) {
        throw new Error(error.message || "Failed to send OTP");
      }

      setResendTimer(60);
    } catch (err: any) {
      setError(err?.message || "Failed to resend code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Auto-verify when OTP is complete
  useEffect(() => {
    if (otp.length === 6 && step === "otp" && !loading) {
      handleVerifyOTP();
    }
  }, [otp, step, loading]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {step === "email" ? "Sign in with email code" : "Enter verification code"}
          </DialogTitle>
          <DialogDescription>
            {step === "email"
              ? "We'll send a 6-digit code to your email"
              : `We sent a code to ${email}`}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {step === "email" ? (
          <form onSubmit={handleSendOTP} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="otp-email">Email</Label>
              <Input
                id="otp-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
                autoFocus
              />
            </div>

            <DialogFooter>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Sending..." : "Send code"}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="otp-code">Verification code</Label>
              <div className="flex justify-center">
                <OTPInput
                  value={otp}
                  onChange={setOtp}
                  disabled={loading}
                  error={!!error}
                />
              </div>
              <p className="text-center text-xs text-muted-foreground">
                Code expires in 10 minutes
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 text-sm">
              <span className="text-muted-foreground">Didn't receive code?</span>
              <Button
                type="button"
                variant="link"
                className="p-0 h-auto font-normal"
                onClick={handleResend}
                disabled={resendTimer > 0 || loading}
              >
                {resendTimer > 0 ? `Resend in ${resendTimer}s` : "Resend"}
              </Button>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setStep("email");
                  setOtp("");
                  setError("");
                }}
                disabled={loading}
              >
                Change email
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
