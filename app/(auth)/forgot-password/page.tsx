"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { forgetPassword } from "@/lib/auth-client";
import { GlassInputWrapper } from "@/components/auth/glass-input-wrapper";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await forgetPassword({
        email,
        redirectTo: "/reset-password",
      });
      setSuccess(true);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : "Failed to send reset email. Please try again.";
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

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
            Check your email
          </h1>
          <p className="mt-2 text-muted-foreground">
            We sent a password reset link to {email}
          </p>
        </div>

        <div className="animate-element animate-delay-200 space-y-2 text-sm text-muted-foreground">
          <p>Click the link in the email to reset your password.</p>
          <p>The link will expire in 15 minutes.</p>
        </div>

        <Link
          href="/sign-in"
          className="animate-element animate-delay-300 inline-flex items-center justify-center gap-2 text-sm text-primary font-medium hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <div className="animate-element animate-delay-100">
        <h1 className="text-4xl md:text-5xl font-serif font-semibold leading-tight tracking-tight">
          Reset password
        </h1>
        <p className="mt-2 text-muted-foreground">
          Enter your email and we&apos;ll send you a reset link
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
      <form className="space-y-5" onSubmit={handleSubmit}>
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
          disabled={loading}
          className="animate-element animate-delay-300 w-full rounded-2xl bg-primary py-4 font-medium text-primary-foreground hover:bg-primary/90 transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
        >
          {loading ? "Sending..." : "Send reset link"}
        </button>
      </form>

      {/* Back link */}
      <Link
        href="/sign-in"
        className="animate-element animate-delay-400 inline-flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to sign in
      </Link>
    </div>
  );
}
