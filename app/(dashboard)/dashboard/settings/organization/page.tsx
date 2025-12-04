"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Loader2, LogOut, AlertTriangle } from "lucide-react";
import { useOrganization } from "@/contexts/organization-context";
import { toast } from "sonner";

export default function OrganizationSettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { currentOrganization, isLoading } = useOrganization();
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);

  const currentUserRole = currentOrganization?.role || "";
  const isOwner = currentUserRole === "OWNER";

  const leaveMutation = useMutation({
    mutationFn: async () => {
      if (!currentOrganization?.id) {
        throw new Error("No organization selected");
      }

      const res = await fetch(
        `/api/organizations/${currentOrganization.id}/members/me/leave`,
        {
          method: "POST",
        }
      );

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to leave organization");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("You have left the organization");
      router.push("/dashboard");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!currentOrganization) {
    return (
      <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
        <Alert variant="destructive">
          <AlertDescription>No organization selected</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6 max-w-4xl">
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Organization Settings</h1>
        <p className="text-muted-foreground mt-1">
          Manage your membership in {currentOrganization.name}
        </p>
      </div>

      {/* Organization Info */}
      <Card>
        <CardHeader>
          <CardTitle>Organization Information</CardTitle>
          <CardDescription>Your current organization details</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Organization Name</p>
              <p className="text-sm text-muted-foreground">
                {currentOrganization.name}
              </p>
            </div>
            <Badge variant={isOwner ? "default" : "secondary"}>
              {currentUserRole}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Danger Zone */}
      <Card className="border-destructive">
        <CardHeader>
          <CardTitle className="text-destructive">Danger Zone</CardTitle>
          <CardDescription>
            Irreversible actions that affect your membership
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isOwner ? (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                You cannot leave this organization because you are the owner.
                Transfer ownership to another member first, or delete the
                organization.
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-medium">Leave Organization</h3>
                  <p className="text-sm text-muted-foreground">
                    You will lose access to all secrets and projects in this
                    organization. Your created secrets will remain accessible to
                    other members.
                  </p>
                </div>
                <Button
                  variant="destructive"
                  onClick={() => setShowLeaveDialog(true)}
                  disabled={leaveMutation.isPending}
                >
                  {leaveMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Leaving...
                    </>
                  ) : (
                    <>
                      <LogOut className="mr-2 h-4 w-4" />
                      Leave Organization
                    </>
                  )}
                </Button>
              </div>

              <Alert>
                <AlertDescription className="text-xs">
                  <strong>What happens when you leave:</strong>
                  <ul className="list-disc list-inside mt-2 space-y-1">
                    <li>Your access to all secrets will be revoked</li>
                    <li>You&apos;ll be removed from all projects and environments</li>
                    <li>Your vault key for this organization will be deleted</li>
                    <li>Secrets you created will remain visible to other members</li>
                    <li>You can be re-invited at any time</li>
                  </ul>
                </AlertDescription>
              </Alert>
            </>
          )}
        </CardContent>
      </Card>

      {/* Leave Confirmation Dialog */}
      <AlertDialog open={showLeaveDialog} onOpenChange={setShowLeaveDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave {currentOrganization.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. You will lose access to all secrets,
              projects, and environments in this organization.
              <br />
              <br />
              You can be re-invited by an owner or admin at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => leaveMutation.mutate()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {leaveMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Leaving...
                </>
              ) : (
                "Leave Organization"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
