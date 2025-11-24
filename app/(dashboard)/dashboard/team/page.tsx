"use client";

import { useState, useEffect } from "react";
import { Loader2, UserPlus, Users, Mail, Activity, Sparkles, Crown } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { InviteMemberDialog } from "@/components/team/invite-member-dialog";
import { PendingInvitesTable } from "@/components/team/pending-invites-table";
import { MembersTable } from "@/components/team/members-table";
import { AuditLogList } from "@/components/team/audit-log-list";
import { useOrganization } from "@/contexts/organization-context";
import { useTeamMembers } from "@/hooks/use-team-members";
import { useInvitations } from "@/hooks/use-invitations";
import { useRSAKeyPair } from "@/hooks/use-rsa-keypair";
import { useBilling } from "@/hooks/use-billing";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { toast } from "sonner";

export default function TeamPage() {
  const router = useRouter();
  const { currentOrganization, isLoading: isOrgLoading } = useOrganization();
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const currentOrgId = currentOrganization?.id;
  const currentUserRole = currentOrganization?.role || "";

  // Get billing info for plan-based access control
  const { hasTeamPlan, plan, isLoading: isLoadingBilling } = useBilling();

  const { members, isLoading: isLoadingMembers } = useTeamMembers(currentOrgId);
  const { invitations, isLoading: isLoadingInvitations } = useInvitations(currentOrgId);
  const { hasKeypair, isLoading: isLoadingKeypair, generateKeypair, isGenerating } =
    useRSAKeyPair();

  // Auto-generate keypair if missing
  useEffect(() => {
    if (!isLoadingKeypair && !hasKeypair && currentOrgId) {
      const personalVaultKey = sessionStorage.getItem("keyvault-vault-key");
      if (personalVaultKey) {
        toast.info("Generating encryption keys...");
        generateKeypair();
      }
    }
  }, [isLoadingKeypair, hasKeypair, currentOrgId, generateKeypair]);

  const isLoading = isOrgLoading || isLoadingMembers || isLoadingInvitations || isLoadingBilling;
  const pendingInvites = invitations.filter((inv) => inv.status === "PENDING");

  const canInvite = currentUserRole === "OWNER" || currentUserRole === "ADMIN";

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!currentOrgId) {
    return (
      <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="text-center space-y-4">
          <Users className="h-12 w-12 text-muted-foreground mx-auto" />
          <h3 className="text-lg font-semibold">No Organization Found</h3>
          <p className="text-muted-foreground max-w-md mx-auto">
            Create an organization to start inviting team members.
          </p>
        </div>
      </div>
    );
  }

  // Access control: Only OWNER and ADMIN can access Team page
  if (currentUserRole !== "OWNER" && currentUserRole !== "ADMIN") {
    return (
      <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="text-center space-y-4">
          <Alert variant="destructive" className="max-w-md mx-auto">
            <AlertDescription>
              <div className="flex flex-col items-center gap-4 py-8">
                <Users className="h-12 w-12" />
                <div>
                  <h3 className="text-lg font-semibold mb-2">Access Denied</h3>
                  <p>
                    Only organization owners and administrators can access team management.
                    Contact your organization owner if you need access.
                  </p>
                </div>
              </div>
            </AlertDescription>
          </Alert>
        </div>
      </div>
    );
  }

  // Plan-based access control: Require TEAM or TEAM_PLUS plan for team features
  if (!hasTeamPlan) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center min-h-[600px] p-4 md:p-6">
        <div className="max-w-lg w-full">
          <Card className="border-2 border-dashed">
            <CardHeader className="text-center pb-4">
              <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-br from-purple-500/20 to-pink-500/20 flex items-center justify-center mb-4">
                <Users className="h-8 w-8 text-purple-500" />
              </div>
              <CardTitle className="text-2xl">Team Features</CardTitle>
              <CardDescription className="text-base">
                Collaborate with your team using advanced team management features
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="bg-muted/50 rounded-lg p-4 space-y-3">
                <h4 className="font-medium flex items-center gap-2">
                  <Crown className="h-4 w-4 text-amber-500" />
                  What you get with Team plans:
                </h4>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <Sparkles className="h-3 w-3 text-purple-500" />
                    Invite up to 10-25 team members
                  </li>
                  <li className="flex items-center gap-2">
                    <Sparkles className="h-3 w-3 text-purple-500" />
                    Role-based access control
                  </li>
                  <li className="flex items-center gap-2">
                    <Sparkles className="h-3 w-3 text-purple-500" />
                    Project-level permissions
                  </li>
                  <li className="flex items-center gap-2">
                    <Sparkles className="h-3 w-3 text-purple-500" />
                    365-day audit log retention
                  </li>
                  <li className="flex items-center gap-2">
                    <Sparkles className="h-3 w-3 text-purple-500" />
                    Priority support
                  </li>
                </ul>
              </div>

              <Alert className="bg-gradient-to-r from-purple-500/10 to-pink-500/10 border-purple-500/20">
                <Sparkles className="h-4 w-4 text-purple-500" />
                <AlertTitle>Your current plan: {plan}</AlertTitle>
                <AlertDescription>
                  Upgrade to a Team plan to unlock collaboration features and invite your teammates.
                </AlertDescription>
              </Alert>

              <div className="flex flex-col gap-3">
                <Button
                  size="lg"
                  className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
                  onClick={() => router.push("/dashboard/billing")}
                >
                  <Sparkles className="mr-2 h-4 w-4" />
                  Upgrade to Team Plan
                </Button>
                <p className="text-xs text-center text-muted-foreground">
                  Starting at $9/month for up to 10 team members
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">Team Management</h1>
          <p className="text-muted-foreground mt-1">
            Manage members, invitations, and access control for {currentOrganization?.name}
          </p>
        </div>
        {canInvite && (
          <Button onClick={() => setInviteDialogOpen(true)} size="lg">
            <UserPlus className="mr-2 h-4 w-4" />
            Invite Team Member
          </Button>
        )}
      </div>

      {/* Key Generation Alert */}
      {isGenerating && (
        <Alert>
          <Loader2 className="h-4 w-4 animate-spin" />
          <AlertDescription>
            Generating encryption keys for secure team collaboration...
          </AlertDescription>
        </Alert>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Members</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{members.length}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Invites</CardTitle>
            <Mail className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pendingInvites.length}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Members</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{members.length}</div>
            <p className="text-xs text-muted-foreground">Total members</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="members" className="space-y-6">
        <TabsList>
          <TabsTrigger value="members">
            Members ({members.length})
          </TabsTrigger>
          <TabsTrigger value="invites">
            Pending Invites ({pendingInvites.length})
          </TabsTrigger>
          <TabsTrigger value="activity">
            Activity
          </TabsTrigger>
        </TabsList>

        <TabsContent value="members">
          <Card>
            <CardHeader>
              <CardTitle>Team Members</CardTitle>
              <CardDescription>
                Manage member roles and permissions
              </CardDescription>
            </CardHeader>
            <CardContent>
              {members.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 px-4 border-2 border-dashed rounded-lg">
                  <Users className="h-12 w-12 text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No members yet</h3>
                  <p className="text-muted-foreground text-center max-w-md">
                    Invite your first team member to start collaborating.
                  </p>
                </div>
              ) : (
                <MembersTable
                  members={members}
                  organizationId={currentOrgId}
                  currentUserRole={currentUserRole}
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="invites">
          <Card>
            <CardHeader>
              <CardTitle>Pending Invitations</CardTitle>
              <CardDescription>
                Manage email invitations sent to potential team members
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PendingInvitesTable
                invitations={invitations}
                organizationId={currentOrgId}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity">
          <AuditLogList />
        </TabsContent>
      </Tabs>

      {/* Invite Member Dialog */}
      {canInvite && (
        <InviteMemberDialog
          open={inviteDialogOpen}
          onOpenChange={setInviteDialogOpen}
          organizationId={currentOrgId}
        />
      )}
    </div>
  );
}
