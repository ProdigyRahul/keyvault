"use client";

import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mail, CheckCircle, ArrowLeft } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { OTPInput } from "@/components/auth/otp-input";
import { GlassInputWrapper } from "@/components/auth/glass-input-wrapper";
import { emailOtp, authClient, useSession } from "@/lib/auth-client";

function EmailCodeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, isPending } = useSession();

  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [resendTimer, setResendTimer] = useState(0);

  // Redirect sign-up attempts to the sign-up page
  useEffect(() => {
    if (searchParams.get("type") === "sign-up") {
      router.replace("/sign-up");
    }
  }, [searchParams, router]);

  // Redirect authenticated users to dashboard
  useEffect(() => {
    if (!isPending && session) {
      const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";
      router.push(callbackUrl);
    }
  }, [session, isPending, router, searchParams]);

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
      const { error: sendError } = await emailOtp.sendVerificationOtp({
        email,
        type: "sign-in",
      });

      if (sendError) {
        throw new Error(sendError.message || "Failed to send code");
      }

      setStep("otp");
      setResendTimer(60);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : "Failed to send code. Please try again.";
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = useCallback(async () => {
    if (otp.length !== 6) {
      setError("Please enter a complete 6-digit code");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const { data, error: verifyError } = await authClient.signIn.emailOtp({
        email,
        otp,
      });

      if (verifyError) {
        throw new Error(verifyError.message || "Invalid verification code");
      }

      setSuccess(true);

      // Redirect after 1.5 seconds
      setTimeout(async () => {
        try {
          await authClient.$fetch('/api/auth/get-session');
        } catch (error) {
          console.error('Session refresh failed:', error);
        }

        router.push("/dashboard");
        router.refresh();
      }, 1500);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : "Invalid code. Please try again.";
      setError(errorMessage);
      setOtp("");
    } finally {
      setLoading(false);
    }
  }, [email, otp, router]);

  // Use ref to avoid re-running effect when callback identity changes
  const handleVerifyOTPRef = useRef(handleVerifyOTP);
  handleVerifyOTPRef.current = handleVerifyOTP;

  // Auto-verify when OTP is complete (6 digits)
  useEffect(() => {
    if (otp.length === 6 && step === "otp" && !loading && !success) {
      handleVerifyOTPRef.current();
    }
  }, [otp, step, loading, success]);

  const handleResend = async () => {
    if (resendTimer > 0) return;

    setError("");
    setLoading(true);
    setOtp("");

    try {
      const { error: sendError } = await emailOtp.sendVerificationOtp({
        email,
        type: "sign-in",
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

  const handleBack = () => {
    if (step === "otp") {
      setStep("email");
      setOtp("");
      setError("");
    } else {
      router.push("/sign-in");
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
            Welcome back!
          </h1>
          <p className="mt-2 text-muted-foreground">
            You have been successfully signed in
          </p>
        </div>
        <div className="animate-element animate-delay-200">
          <p className="text-sm text-muted-foreground">
            Redirecting to dashboard...
          </p>
        </div>
      </div>
    );
  }

  // Email entry step
  if (step === "email") {
    return (
      <div className="flex flex-col gap-6">
        {/* Back button */}
        <button
          onClick={handleBack}
          className="animate-element animate-delay-100 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to sign in
        </button>

        {/* Heading */}
        <div className="animate-element animate-delay-100 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
              <Mail className="w-10 h-10 text-primary" />
            </div>
          </div>
          <h1 className="text-4xl md:text-5xl font-serif font-semibold leading-tight tracking-tight">
            Sign in with email
          </h1>
          <p className="mt-2 text-muted-foreground">
            We&apos;ll send a 6-digit verification code to your email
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

        {/* Email form */}
        <form onSubmit={handleSendOTP} className="space-y-5">
          <div className="animate-element animate-delay-200">
            <label className="text-sm font-medium text-muted-foreground ml-1 mb-1.5 block">
              Email Address
            </label>
            <GlassInputWrapper>
              <input
                name="email"
                type="email"
                placeholder="Enter your email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-transparent text-sm p-4 rounded-2xl focus:outline-none placeholder:text-muted-foreground/50"
                required
                disabled={loading}
                autoFocus
              />
            </GlassInputWrapper>
          </div>

          <button
            type="submit"
            disabled={loading || !email}
            className="animate-element animate-delay-300 w-full rounded-2xl bg-primary py-4 font-medium text-primary-foreground hover:bg-primary/90 transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
          >
            {loading ? "Sending code..." : "Send verification code"}
          </button>
        </form>

        {/* Links */}
        <div className="animate-element animate-delay-400 space-y-2 text-center">
          <p className="text-sm text-muted-foreground">
            Don&apos;t have an account?{" "}
            <Link href="/sign-up" className="text-primary font-medium hover:underline">
              Create account
            </Link>
          </p>
        </div>
      </div>
    );
  }

  // OTP entry step
  return (
    <div className="flex flex-col gap-6">
      {/* Back button */}
      <button
        onClick={handleBack}
        className="animate-element animate-delay-100 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit"
      >
        <ArrowLeft className="w-4 h-4" />
        Change email
      </button>

      {/* Heading */}
      <div className="animate-element animate-delay-100 text-center">
        <div className="flex justify-center mb-4">
          <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
            <Mail className="w-10 h-10 text-primary" />
          </div>
        </div>
        <h1 className="text-4xl md:text-5xl font-serif font-semibold leading-tight tracking-tight">
          Enter verification code
        </h1>
        <p className="mt-2 text-muted-foreground">
          We sent a 6-digit code to {email}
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
          disabled={resendTimer > 0 || loading}
          className="text-primary font-medium hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {resendTimer > 0 ? `Resend in ${resendTimer}s` : "Resend code"}
        </button>
      </div>

      {/* Links */}
      <div className="animate-element animate-delay-400 text-center">
        <p className="text-xs text-muted-foreground">
          Check your spam folder if you don&apos;t see the email
        </p>
      </div>
    </div>
  );
}

function EmailCodeSkeleton() {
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
      <div className="h-14 bg-muted rounded-2xl animate-pulse" />
    </div>
  );
}

export default function EmailCodePage() {
  return (
    <Suspense fallback={<EmailCodeSkeleton />}>
      <EmailCodeContent />
    </Suspense>
  );
}
