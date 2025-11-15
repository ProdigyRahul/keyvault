"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { signUp, authClient, useSession } from "@/lib/auth-client";
import { EmailOTPModal } from "@/components/auth/email-otp-modal";

export default function SignUpPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showOTPModal, setShowOTPModal] = useState(false);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);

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
      // Redirect to verify-email page after successful signup
      router.push(`/verify-email?email=${encodeURIComponent(email)}`);
    } catch (err: any) {
      setError(err?.message || "Failed to create account");
    } finally {
      setLoading(false);
    }
  };

  const handleSocialSignUp = async (provider: "google" | "github") => {
    setLoading(true);
    setError("");

    // Google uses popup mode, GitHub uses redirect mode
    if (provider === "google") {
      try {
        // Get OAuth URL without auto-redirect
        const result = await authClient.signIn.social({
          provider,
          disableRedirect: true,
          callbackURL: "/dashboard",
        });

        // Check for errors
        if (!result || !result.data || !result.data.url) {
          setError(`Failed to initialize ${provider} sign-up`);
          setLoading(false);
          return;
        }

        // Open OAuth in popup window
        const popup = window.open(
          result.data.url,
          "oauth-popup",
          "width=500,height=600,left=100,top=100"
        );

        if (!popup) {
          setError("Popup blocked. Please allow popups and try again.");
          setLoading(false);
          return;
        }

        // Poll for popup closure
        pollIntervalRef.current = setInterval(async () => {
          if (popup.closed) {
            // Clear interval
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }

            // Check if authentication succeeded
            const currentSession = await authClient.getSession();

            if (currentSession?.data?.user) {
              // Success - redirect to dashboard
              router.push("/dashboard");
            } else {
              // Popup closed without successful auth (cancelled or failed)
              setLoading(false);
            }
          }
        }, 500);

        // Timeout protection (60 seconds)
        setTimeout(() => {
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }
          if (popup && !popup.closed) {
            popup.close();
          }
          setLoading(false);
          setError("Sign-up timed out. Please try again.");
        }, 60000);
      } catch (err: any) {
        setError(err?.message || `Failed to sign up with ${provider}`);
        setLoading(false);
      }
    } else {
      // GitHub: Use simple redirect mode
      try {
        await authClient.signIn.social({
          provider,
          callbackURL: "/dashboard",
        });
      } catch (err: any) {
        setError(err?.message || `Failed to sign up with ${provider}`);
        setLoading(false);
      }
    }
  };

  // Cleanup on component unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, []);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create an account</CardTitle>
        <CardDescription>
          Get started with KeyVault in less than a minute
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleEmailSignUp} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              type="text"
              placeholder="John Doe"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <PasswordInput
              id="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
            />
            <p className="text-xs text-muted-foreground">
              At least 8 characters, 1 uppercase, 1 number
            </p>
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Creating account..." : "Create account"}
          </Button>
        </form>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-card px-2 text-muted-foreground">
              Or continue with
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Button
            variant="outline"
            onClick={() => handleSocialSignUp("google")}
            disabled={loading}
          >
            Google
          </Button>
          <Button
            variant="outline"
            onClick={() => handleSocialSignUp("github")}
            disabled={loading}
          >
            GitHub
          </Button>
        </div>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <Separator />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-card px-2 text-muted-foreground">
              Or
            </span>
          </div>
        </div>

        <Button
          variant="link"
          className="w-full"
          onClick={() => setShowOTPModal(true)}
          disabled={loading}
        >
          Sign up with email code
        </Button>
      </CardContent>
      <CardFooter className="flex justify-center">
        <p className="text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link href="/sign-in" className="text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </CardFooter>

      <EmailOTPModal
        open={showOTPModal}
        onOpenChange={setShowOTPModal}
        type="sign-up"
      />
    </Card>
  );
}
