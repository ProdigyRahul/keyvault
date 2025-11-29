"use client";

import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mail, CheckCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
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

  const handleVerifyOTP = useCallback(async () => {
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
      // Use signIn.emailOtp to verify OTP and create session
      const { data, error: verifyError } = await signIn.emailOtp({
        email,
        otp,
      });

      if (verifyError) {
        throw new Error(verifyError.message || "Invalid verification code");
      }

      setSuccess(true);

      // Check if session was created
      const hasSession = !!data?.token || !!session?.user;

      // Redirect after 1.5 seconds, with session refresh
      setTimeout(async () => {
        try {
          await authClient.$fetch('/api/auth/get-session');
        } catch (error) {
          console.error('Session refresh failed:', error);
        }

        if (hasSession) {
          router.push("/onboarding/user-type");
        } else {
          router.push(`/sign-in?verified=true&email=${encodeURIComponent(email || '')}`);
        }

        router.refresh();
      }, 1500);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : "Invalid code. Please try again.";
      setError(errorMessage);
      setOtp("");
    } finally {
      setLoading(false);
    }
  }, [email, otp, router, session]);

  // Use ref to avoid re-running effect when callback identity changes
  const handleVerifyOTPRef = useRef(handleVerifyOTP);
  handleVerifyOTPRef.current = handleVerifyOTP;

  // Auto-verify when OTP is complete (6 digits)
  useEffect(() => {
    if (otp.length === 6 && !loading && !success) {
      handleVerifyOTPRef.current();
    }
  }, [otp, loading, success]);

  const handleResend = async () => {
    if (!email || resendTimer > 0) return;

    setError("");
    setLoading(true);
    setOtp("");

    try {
      const { error: sendError } = await emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
      });

      if (sendError) {
        throw new Error(sendError.message || "Failed to send code");
      }

      setResendTimer(60);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : "Failed to resend code. Please try again.";
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // Success state
  if (success) {
    return (
      <div className="flex flex-col gap-6 text-center">
        <div className="animate-element animate-delay-100">
          <div className="flex justify-center mb-4">
            <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
              <CheckCircle className="w-10 h-10 text-primary" />
            </div>
          </div>
          <h1 className="text-4xl md:text-5xl font-serif font-semibold leading-tight tracking-tight">
            Email verified!
          </h1>
          <p className="mt-2 text-muted-foreground">
            Your email has been successfully verified
          </p>
        </div>
        <div className="animate-element animate-delay-200">
          <p className="text-sm text-muted-foreground">
            Setting up your account...
          </p>
        </div>
      </div>
    );
  }

  // OTP entry state
  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <div className="animate-element animate-delay-100 text-center">
        <div className="flex justify-center mb-4">
          <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
            <Mail className="w-10 h-10 text-primary" />
          </div>
        </div>
        <h1 className="text-4xl md:text-5xl font-serif font-semibold leading-tight tracking-tight">
          Verify your email
        </h1>
        <p className="mt-2 text-muted-foreground">
          {email
            ? `Enter the 6-digit code sent to ${email}`
            : "Enter the 6-digit code sent to your email"}
        </p>
      </div>

      {/* Error alert */}
      {error && (
        <div className="animate-element animate-delay-200">
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </div>
      )}

      {/* OTP Input */}
      <div className="animate-element animate-delay-200 space-y-3">
        <label className="text-center text-sm font-medium text-muted-foreground block">
          Verification code
        </label>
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

      {/* Resend */}
      <div className="animate-element animate-delay-300 flex items-center justify-center gap-2 text-sm">
        <span className="text-muted-foreground">Didn&apos;t receive the code?</span>
        <button
          type="button"
          onClick={handleResend}
          disabled={resendTimer > 0 || loading || !email}
          className="text-primary font-medium hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {resendTimer > 0 ? `Resend in ${resendTimer}s` : "Resend code"}
        </button>
      </div>

      {/* Links */}
      <div className="animate-element animate-delay-400 space-y-2 text-center">
        <p className="text-sm text-muted-foreground">
          Already verified?{" "}
          <Link href="/sign-in" className="text-primary font-medium hover:underline">
            Sign in
          </Link>
        </p>
        <p className="text-xs text-muted-foreground">
          Check your spam folder if you don&apos;t see the email
        </p>
      </div>
    </div>
  );
}

function VerifyEmailSkeleton() {
  return (
    <div className="flex flex-col gap-6 text-center">
      <div className="flex justify-center">
        <div className="w-20 h-20 bg-muted rounded-full animate-pulse" />
      </div>
      <div className="space-y-2">
        <div className="h-12 w-3/4 mx-auto bg-muted rounded animate-pulse" />
        <div className="h-5 w-2/3 mx-auto bg-muted rounded animate-pulse" />
      </div>
      <div className="h-14 bg-muted rounded-2xl animate-pulse" />
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<VerifyEmailSkeleton />}>
      <VerifyEmailContent />
    </Suspense>
  );
}
