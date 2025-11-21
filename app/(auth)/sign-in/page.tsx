"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { signIn, useSession } from "@/lib/auth-client";
import { EmailOTPModal } from "@/components/auth/email-otp-modal";
import { GlassInputWrapper } from "@/components/auth/glass-input-wrapper";
import { GoogleIcon, GitHubIcon } from "@/components/auth/social-icons";

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, isPending } = useSession();

  // Check for verification success and email from URL params
  const isVerified = searchParams.get("verified") === "true";
  const emailParam = searchParams.get("email");

  const [email, setEmail] = useState(emailParam || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showOTPModal, setShowOTPModal] = useState(false);

  // Redirect authenticated users to dashboard or callbackUrl
  useEffect(() => {
    if (!isPending && session) {
      const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";
      router.push(callbackUrl);
    }
  }, [session, isPending, router, searchParams]);

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await signIn.email({
        email,
        password,
      });
      router.push("/dashboard");
    } catch (err) {
      setError("Invalid email or password");
    } finally {
      setLoading(false);
    }
  };

  const handleSocialSignIn = async (provider: "google" | "github") => {
    setLoading(true);
    setError("");

    try {
      await signIn.social({
        provider,
        callbackURL: "/dashboard",
      });
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : `Failed to sign in with ${provider}`;
      setError(errorMessage);
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <div className="animate-element animate-delay-100">
        <h1 className="text-4xl md:text-5xl font-serif font-semibold leading-tight tracking-tight">
          Welcome back
        </h1>
        <p className="mt-2 text-muted-foreground">
          Access your KeyVault and secure your digital life.
        </p>
      </div>

      {/* Alerts */}
      {isVerified && (
        <div className="animate-element animate-delay-200">
          <Alert className="bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800">
            <AlertDescription className="text-green-800 dark:text-green-200">
              ✓ Email verified successfully! Please sign in to continue.
            </AlertDescription>
          </Alert>
        </div>
      )}

      {error && (
        <div className="animate-element animate-delay-200">
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </div>
      )}

      {/* Form */}
      <form className="space-y-5" onSubmit={handleEmailSignIn}>
        {/* Email field */}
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
            />
          </GlassInputWrapper>
        </div>

        {/* Password field */}
        <div className="animate-element animate-delay-300">
          <div className="flex items-center justify-between ml-1 mb-1.5">
            <label className="text-sm font-medium text-muted-foreground">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-sm text-primary hover:underline font-medium"
            >
              Forgot password?
            </Link>
          </div>
          <GlassInputWrapper>
            <div className="relative">
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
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
        </div>

        {/* Sign in button */}
        <button
          type="submit"
          disabled={loading}
          className="animate-element animate-delay-400 w-full rounded-2xl bg-primary py-4 font-medium text-primary-foreground hover:bg-primary/90 transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
        >
          {loading ? "Signing in..." : "Sign In"}
        </button>
      </form>

      {/* Divider */}
      <div className="animate-element animate-delay-500 relative flex items-center justify-center my-2">
        <span className="w-full border-t border-border"></span>
        <span className="px-4 text-xs uppercase tracking-widest text-muted-foreground bg-background absolute">
          Or continue with
        </span>
      </div>

      {/* Social buttons */}
      <div className="grid grid-cols-2 gap-4">
        <button
          onClick={() => handleSocialSignIn("google")}
          disabled={loading}
          className="animate-element animate-delay-600 flex items-center justify-center gap-3 border border-border bg-card hover:bg-secondary/50 rounded-2xl py-4 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <GoogleIcon />
          <span className="font-medium">Google</span>
        </button>
        <button
          onClick={() => handleSocialSignIn("github")}
          disabled={loading}
          className="animate-element animate-delay-600 flex items-center justify-center gap-3 border border-border bg-card hover:bg-secondary/50 rounded-2xl py-4 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <GitHubIcon />
          <span className="font-medium">GitHub</span>
        </button>
      </div>

      {/* Email OTP link */}
      <button
        onClick={() => setShowOTPModal(true)}
        disabled={loading}
        className="animate-element animate-delay-700 text-sm text-primary hover:underline font-medium transition-colors"
      >
        Sign in with email code
      </button>

      {/* Sign up link */}
      <p className="animate-element animate-delay-800 text-center text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link href="/sign-up" className="text-primary font-medium hover:underline transition-colors">
          Create Account
        </Link>
      </p>

      <EmailOTPModal
        open={showOTPModal}
        onOpenChange={setShowOTPModal}
        type="sign-in"
      />
    </div>
  );
}

function SignInSkeleton() {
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
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<SignInSkeleton />}>
      <SignInForm />
    </Suspense>
  );
}
