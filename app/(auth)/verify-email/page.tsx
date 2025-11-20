"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { Mail, CheckCircle } from "lucide-react";
import { OTPInput } from "@/components/auth/otp-input";
import { emailOtp, useSession, authClient, signIn } from "@/lib/auth-client";

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const email = searchParams.get("email");

  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [resendTimer, setResendTimer] = useState(0);

  // Countdown timer for resend
  useEffect(() => {
    if (resendTimer > 0) {
      const timer = setTimeout(() => setResendTimer(resendTimer - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendTimer]);

  // Auto-verify when OTP is complete (6 digits)
  useEffect(() => {
    if (otp.length === 6 && !loading && !success) {
      handleVerifyOTP();
    }
  }, [otp, loading, success]);

  const handleVerifyOTP = async () => {
    if (!email) {
      setError("No email address found. Please sign up again.");
      return;
    }

    if (otp.length !== 6) {
      setError("Please enter a complete 6-digit code");
      return;
    }

    setError("");
    setLoading(true);

    try {
      // Use signIn.emailOtp to verify OTP and create session (same as EmailOTPModal)
      const { data, error: verifyError } = await signIn.emailOtp({
        email,
        otp,
      });

      if (verifyError) {
        throw new Error(verifyError.message || "Invalid verification code");
      }

      setSuccess(true);

      // Check if session was created (signIn.emailOtp returns token on success)
      const hasSession = !!data?.token || !!session?.user;

      // Redirect after 1.5 seconds, with session refresh
      setTimeout(async () => {
        // Force session refresh to ensure it's available in React Query cache
        try {
          await authClient.$fetch('/api/auth/get-session');
        } catch (error) {
          // Session refresh failed, but continue anyway (fallback to sign-in)
          console.error('Session refresh failed:', error);
        }

        // Redirect based on session availability
        if (hasSession) {
          router.push("/onboarding/user-type");
        } else {
          // Fallback: no session created (e.g., verified from different device)
          router.push(`/sign-in?verified=true&email=${encodeURIComponent(email || '')}`);
        }

        router.refresh();
      }, 1500);
    } catch (err: any) {
      setError(err?.message || "Invalid code. Please try again.");
      setOtp(""); // Clear OTP on error
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email || resendTimer > 0) return;

    setError("");
    setLoading(true);
    setOtp("");

    try {
      // Send new verification OTP
      const { data, error: sendError } = await emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
      });

      if (sendError) {
        throw new Error(sendError.message || "Failed to send code");
      }

      setResendTimer(60); // 60 second cooldown
    } catch (err: any) {
      setError(err?.message || "Failed to resend code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Success state
  if (success) {
    return (
      <Card>
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
              <CheckCircle className="w-8 h-8 text-primary" />
            </div>
          </div>
          <CardTitle>Email verified!</CardTitle>
          <CardDescription>
            Your email has been successfully verified
          </CardDescription>
        </CardHeader>
        <CardContent className="text-center">
          <p className="text-sm text-muted-foreground">
            Setting up your account...
          </p>
        </CardContent>
      </Card>
    );
  }

  // OTP entry state
  return (
    <Card>
      <CardHeader className="text-center">
        <div className="flex justify-center mb-4">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
            <Mail className="w-8 h-8 text-primary" />
          </div>
        </div>
        <CardTitle>Verify your email</CardTitle>
        <CardDescription>
          {email
            ? `Enter the 6-digit code sent to ${email}`
            : "Enter the 6-digit code sent to your email"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="space-y-3">
          <Label htmlFor="otp-input" className="text-center block">
            Verification code
          </Label>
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

        <div className="flex items-center justify-center gap-2 text-sm pt-2">
          <span className="text-muted-foreground">Didn't receive the code?</span>
          <Button
            type="button"
            variant="link"
            className="p-0 h-auto font-normal"
            onClick={handleResend}
            disabled={resendTimer > 0 || loading || !email}
          >
            {resendTimer > 0 ? `Resend in ${resendTimer}s` : "Resend code"}
          </Button>
        </div>
      </CardContent>
      <CardFooter className="flex flex-col space-y-4">
        <div className="text-sm text-muted-foreground text-center">
          Already verified?{" "}
          <Link href="/sign-in" className="text-primary hover:underline">
            Sign in
          </Link>
        </div>
        <div className="text-xs text-muted-foreground text-center">
          Check your spam folder if you don't see the email
        </div>
      </CardFooter>
    </Card>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={
      <Card>
        <CardContent className="p-8">
          <div className="flex justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        </CardContent>
      </Card>
    }>
      <VerifyEmailContent />
    </Suspense>
  );
}
