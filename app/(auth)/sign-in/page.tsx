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
import { signIn, authClient, useSession } from "@/lib/auth-client";
import { EmailOTPModal } from "@/components/auth/email-otp-modal";

export default function SignInPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showOTPModal, setShowOTPModal] = useState(false);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);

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

    // Google uses popup mode, GitHub uses redirect mode
    if (provider === "google") {
      try {
        // Get OAuth URL without auto-redirect
        const result = await signIn.social({
          provider,
          disableRedirect: true,
          callbackURL: "/dashboard",
        });

        // Check for errors
        if (!result || !result.data || !result.data.url) {
          setError(`Failed to initialize ${provider} sign-in`);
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
          setError("Sign-in timed out. Please try again.");
        }, 60000);
      } catch (err: any) {
        setError(err?.message || `Failed to sign in with ${provider}`);
        setLoading(false);
      }
    } else {
      // GitHub: Use simple redirect mode
      try {
        await signIn.social({
          provider,
          callbackURL: "/dashboard",
        });
      } catch (err: any) {
        setError(err?.message || `Failed to sign in with ${provider}`);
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
        <CardTitle>Sign in</CardTitle>
        <CardDescription>
          Enter your credentials to access your vault
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleEmailSignIn} className="space-y-4">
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
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link
                href="/forgot-password"
                className="text-sm text-primary hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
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
            onClick={() => handleSocialSignIn("google")}
            disabled={loading}
          >
            Google
          </Button>
          <Button
            variant="outline"
            onClick={() => handleSocialSignIn("github")}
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
          Sign in with email code
        </Button>
      </CardContent>
      <CardFooter className="flex justify-center">
        <p className="text-sm text-muted-foreground">
          Don't have an account?{" "}
          <Link href="/sign-up" className="text-primary hover:underline">
            Sign up
          </Link>
        </p>
      </CardFooter>

      <EmailOTPModal
        open={showOTPModal}
        onOpenChange={setShowOTPModal}
        type="sign-in"
      />
    </Card>
  );
}
