"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { signUp, signIn, useSession, emailOtp } from "@/lib/auth-client";
import { EmailOTPModal } from "@/components/auth/email-otp-modal";
import { GlassInputWrapper } from "@/components/auth/glass-input-wrapper";
import { GoogleIcon, GitHubIcon } from "@/components/auth/social-icons";

function SignUpForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, isPending } = useSession();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showOTPModal, setShowOTPModal] = useState(false);

  // Redirect authenticated users to dashboard
  useEffect(() => {
    if (!isPending && session) {
      const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";
      router.push(callbackUrl);
    }
  }, [session, isPending, router, searchParams]);

  const validatePassword = (pwd: string): string | null => {
    if (pwd.length < 8) {
      return "Password must be at least 8 characters";
    }
    if (!/[A-Z]/.test(pwd)) {
      return "Password must contain at least one uppercase letter";
    }
    if (!/[0-9]/.test(pwd)) {
      return "Password must contain at least one number";
    }
    return null;
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    // Client-side validation
    const passwordError = validatePassword(password);
    if (passwordError) {
      setError(passwordError);
      setLoading(false);
      return;
    }

    try {
      await signUp.email({
        name: name || email.split("@")[0], // Use email prefix if name is empty
        email,
        password,
      });

      // Send sign-in type OTP (creates session when verified)
      const { error: otpError } = await emailOtp.sendVerificationOtp({
        email,
        type: "sign-in",
      });

      if (otpError) {
        throw new Error(otpError.message || "Failed to send verification code");
      }

      // Redirect to verify-email page after successful signup
      router.push(`/verify-email?email=${encodeURIComponent(email)}`);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : "Failed to create account";
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleSocialSignUp = async (provider: "google" | "github") => {
    setLoading(true);
    setError("");

    try {
      await signIn.social({
        provider,
        callbackURL: "/dashboard",
      });
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : `Failed to sign up with ${provider}`;
      setError(errorMessage);
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <div className="animate-element animate-delay-100">
        <h1 className="text-4xl md:text-5xl font-serif font-semibold leading-tight tracking-tight">
          Create account
        </h1>
        <p className="mt-2 text-muted-foreground">
          Get started with KeyVault in less than a minute.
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

      {/* Form */}
      <form className="space-y-5" onSubmit={handleEmailSignUp}>
        {/* Name field */}
        <div className="animate-element animate-delay-200">
          <label className="text-sm font-medium text-muted-foreground ml-1 mb-1.5 block">
            Full Name
          </label>
          <GlassInputWrapper>
            <input
              name="name"
              type="text"
              placeholder="Enter your full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-transparent text-sm p-4 rounded-2xl focus:outline-none placeholder:text-muted-foreground/50"
              disabled={loading}
            />
          </GlassInputWrapper>
        </div>

        {/* Email field */}
        <div className="animate-element animate-delay-300">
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
            />
          </GlassInputWrapper>
        </div>

        {/* Password field */}
        <div className="animate-element animate-delay-400">
          <label className="text-sm font-medium text-muted-foreground ml-1 mb-1.5 block">
            Password
          </label>
          <GlassInputWrapper>
            <div className="relative">
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                placeholder="Create a strong password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-transparent text-sm p-4 pr-12 rounded-2xl focus:outline-none placeholder:text-muted-foreground/50"
                required
                disabled={loading}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-3 flex items-center p-2"
                disabled={loading}
              >
                {showPassword ? (
                  <EyeOff className="w-5 h-5 text-muted-foreground hover:text-foreground transition-colors" />
                ) : (
                  <Eye className="w-5 h-5 text-muted-foreground hover:text-foreground transition-colors" />
                )}
              </button>
            </div>
          </GlassInputWrapper>
          <p className="text-xs text-muted-foreground mt-1.5 ml-1">
            At least 8 characters, 1 uppercase, 1 number
          </p>
        </div>

        {/* Create account button */}
        <button
          type="submit"
          disabled={loading}
          className="animate-element animate-delay-500 w-full rounded-2xl bg-primary py-4 font-medium text-primary-foreground hover:bg-primary/90 transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
        >
          {loading ? "Creating account..." : "Create Account"}
        </button>
      </form>

      {/* Divider */}
      <div className="animate-element animate-delay-600 relative flex items-center justify-center my-2">
        <span className="w-full border-t border-border"></span>
        <span className="px-4 text-xs uppercase tracking-widest text-muted-foreground bg-background absolute">
          Or continue with
        </span>
      </div>

      {/* Social buttons */}
      <div className="grid grid-cols-2 gap-4">
        <button
          onClick={() => handleSocialSignUp("google")}
          disabled={loading}
          className="animate-element animate-delay-700 flex items-center justify-center gap-3 border border-border bg-card hover:bg-secondary/50 rounded-2xl py-4 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <GoogleIcon />
          <span className="font-medium">Google</span>
        </button>
        <button
          onClick={() => handleSocialSignUp("github")}
          disabled={loading}
          className="animate-element animate-delay-700 flex items-center justify-center gap-3 border border-border bg-card hover:bg-secondary/50 rounded-2xl py-4 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <GitHubIcon />
          <span className="font-medium">GitHub</span>
        </button>
      </div>

      {/* Email OTP link */}
      <button
        onClick={() => setShowOTPModal(true)}
        disabled={loading}
        className="animate-element animate-delay-800 text-sm text-primary hover:underline font-medium transition-colors"
      >
        Sign up with email code
      </button>

      {/* Sign in link */}
      <p className="animate-element animate-delay-900 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/sign-in" className="text-primary font-medium hover:underline transition-colors">
          Sign In
        </Link>
      </p>

      <EmailOTPModal
        open={showOTPModal}
        onOpenChange={setShowOTPModal}
        type="sign-up"
      />
    </div>
  );
}

function SignUpSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-2">
        <div className="h-12 w-3/4 bg-muted rounded animate-pulse" />
        <div className="h-5 w-2/3 bg-muted rounded animate-pulse" />
      </div>
      <div className="space-y-5">
        <div className="h-14 bg-muted rounded-2xl animate-pulse" />
        <div className="h-14 bg-muted rounded-2xl animate-pulse" />
        <div className="h-14 bg-muted rounded-2xl animate-pulse" />
        <div className="h-14 bg-muted rounded-2xl animate-pulse" />
      </div>
    </div>
  );
}

export default function SignUpPage() {
  return (
    <Suspense fallback={<SignUpSkeleton />}>
      <SignUpForm />
    </Suspense>
  );
}
