"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2, Mail, CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import { useSession } from "@/lib/auth-client";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useInvitations } from "@/hooks/use-invitations";

interface InviteDetails {
  inviteeEmail: string;
  organizationName: string;
  role: string;
  expiresAt: string;
}

export default function VerifyInvitePage() {
  const params = useParams();
  const router = useRouter();
  const { data: session, isPending: isSessionLoading } = useSession();
  const token = params?.token as string;
  const { acceptInvitation, isAccepting, declineInvitation, isDeclining } = useInvitations();

  const [inviteDetails, setInviteDetails] = useState<InviteDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const fetchInviteDetails = async () => {
      if (!token) return;

      try {
        const res = await fetch(`/api/invites/${token}`);
        if (!res.ok) {
          const errorData = await res.json();
          setError(errorData.error || "Invalid or expired invitation");
          setIsLoading(false);
          return;
        }

        const data = await res.json();
        setInviteDetails(data);
        setIsLoading(false);
      } catch (err) {
        console.error("Failed to fetch invite:", err);
        setError("Failed to load invitation details");
        setIsLoading(false);
      }
    };

    if (!isSessionLoading) {
      fetchInviteDetails();
    }
  }, [token, isSessionLoading]);

  const handleAccept = () => {
    if (!token) return;

    acceptInvitation(token, {
      onSuccess: (data) => {
        // Show success toast with message from API
        if (data.message) {
          toast.success(data.message);
        }
        setSuccess(true);
        setTimeout(() => {
          router.push("/dashboard/team");
        }, 2000);
      },
      onError: (err: Error) => {
        setError(err.message);
      },
    });
  };

  const handleDecline = () => {
    if (!token) return;

    declineInvitation(token, {
      onSuccess: () => {
        router.push("/dashboard");
      },
    });
  };

  // Loading state
  if (isLoading || isSessionLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Loader2 className="h-12 w-12 animate-spin text-muted-foreground mb-4" />
            <p className="text-muted-foreground">Loading invitation...</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Not logged in - redirect to sign in
  if (!session?.user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <Mail className="h-12 w-12 text-primary mx-auto mb-4" />
            <CardTitle>Sign in required</CardTitle>
            <CardDescription>
              You need to be signed in to accept this invitation
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                Please sign in or create an account to continue.
              </AlertDescription>
            </Alert>
          </CardContent>
          <CardFooter className="flex justify-center">
            <Button
              onClick={() => router.push(`/sign-in?callbackUrl=/verify-invite/${token}`)}
            >
              Sign in
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  // Success state
  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CheckCircle2 className="h-16 w-16 text-green-500 mx-auto mb-4" />
            <CardTitle>Invitation accepted!</CardTitle>
            <CardDescription>
              You&apos;ve successfully joined the organization. Redirecting...
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <XCircle className="h-16 w-16 text-destructive mx-auto mb-4" />
            <CardTitle>Invalid invitation</CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
          <CardFooter className="flex justify-center">
            <Button variant="outline" onClick={() => router.push("/dashboard")}>
              Go to Dashboard
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  // Email mismatch warning
  const emailMismatch =
    inviteDetails &&
    session.user.email.toLowerCase() !== inviteDetails.inviteeEmail.toLowerCase();

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <Mail className="h-12 w-12 text-primary mx-auto mb-4" />
          <CardTitle>You&apos;ve been invited!</CardTitle>
          <CardDescription>
            You&apos;ve been invited to join <strong>{inviteDetails?.organizationName}</strong>
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Role Badge */}
          <div className="flex items-center justify-center gap-2">
            <span className="text-sm text-muted-foreground">Your role:</span>
            <Badge className="text-sm">{inviteDetails?.role}</Badge>
          </div>

          {/* Email Mismatch Warning */}
          {emailMismatch && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                This invitation is for <strong>{inviteDetails?.inviteeEmail}</strong>.
                You are logged in as <strong>{session.user.email}</strong>.
                Please sign out and sign in with the correct email address.
              </AlertDescription>
            </Alert>
          )}

          {/* Expiry Info */}
          <div className="text-center text-sm text-muted-foreground">
            This invitation expires{" "}
            {inviteDetails?.expiresAt &&
              new Date(inviteDetails.expiresAt).toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
                hour: "numeric",
                minute: "numeric",
              })}
          </div>
        </CardContent>

        <CardFooter className="flex gap-3">
          <Button
            variant="outline"
            onClick={handleDecline}
            disabled={isDeclining || emailMismatch || isAccepting}
            className="flex-1"
          >
            {isDeclining ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Declining...
              </>
            ) : (
              "Decline"
            )}
          </Button>
          <Button
            onClick={handleAccept}
            disabled={isAccepting || emailMismatch || isDeclining}
            className="flex-1"
          >
            {isAccepting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Accepting...
              </>
            ) : (
              "Accept invitation"
            )}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
