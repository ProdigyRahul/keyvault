"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Mail, ArrowRight } from "lucide-react";
import { useSession } from "@/lib/auth-client";

export default function VerifyInviteCodePage() {
  const router = useRouter();
  const { data: session } = useSession();
  const [code, setCode] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validate code format
    if (!/^\d{6}$/.test(code)) {
      setError("Invalid code format. Please enter a 6-digit code.");
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`/api/invites/by-code/${code}`);
      const data = await response.json();

      if (!response.ok) {
        if (response.status === 401) {
          // Not authenticated, redirect to sign-in
          router.push(`/sign-in?callbackUrl=/verify-invite`);
          return;
        }

        throw new Error(data.error || "Failed to verify code");
      }

      // Redirect to token-based verification page
      router.push(`/verify-invite/${data.token}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
      setIsLoading(false);
    }
  };

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Only allow digits and max 6 characters
    const value = e.target.value.replace(/\D/g, "").slice(0, 6);
    setCode(value);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-background to-muted/20">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-2">
            <Mail className="w-6 h-6 text-primary" />
          </div>
          <CardTitle className="text-2xl">Verify Invitation Code</CardTitle>
          <CardDescription>
            Enter the 6-digit code from your invitation email
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {!session?.user && (
            <Alert>
              <AlertDescription>
                You need to sign in first to verify an invitation code.{" "}
                <Button
                  variant="link"
                  className="p-0 h-auto"
                  onClick={() => router.push("/sign-in?callbackUrl=/verify-invite")}
                >
                  Sign in now
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="code">Invitation Code</Label>
              <Input
                id="code"
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                placeholder="000000"
                value={code}
                onChange={handleCodeChange}
                maxLength={6}
                className="text-center text-2xl font-mono tracking-widest"
                disabled={isLoading || !session?.user}
                autoFocus
                required
              />
              <p className="text-xs text-muted-foreground text-center">
                Enter the 6-digit code from your email
              </p>
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={isLoading || code.length !== 6 || !session?.user}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  Verify Code
                  <ArrowRight className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          <div className="text-center text-sm text-muted-foreground">
            <p>
              Have an invitation link?{" "}
              <Button
                variant="link"
                className="p-0 h-auto"
                onClick={() => router.push("/dashboard/team")}
              >
                Go to Dashboard
              </Button>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
