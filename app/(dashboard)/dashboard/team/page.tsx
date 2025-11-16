"use client";

import { useState, useEffect } from "react";
import { Loader2, UserPlus, Users, Mail, Key, Activity } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { InviteMemberDialog } from "@/components/team/invite-member-dialog";
import { PendingInvitesTable } from "@/components/team/pending-invites-table";
import { PendingKeySharesTable } from "@/components/team/pending-key-shares-table";
import { MembersTable } from "@/components/team/members-table";
import { AuditLogList } from "@/components/team/audit-log-list";
import { useOrganization } from "@/contexts/organization-context";
import { useTeamMembers } from "@/hooks/use-team-members";
import { useInvitations } from "@/hooks/use-invitations";
import { useRSAKeyPair } from "@/hooks/use-rsa-keypair";
import { useKeyShare } from "@/hooks/use-key-share";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "sonner";

export default function TeamPage() {
  const { currentOrganization, isLoading: isOrgLoading } = useOrganization();
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const currentOrgId = currentOrganization?.id;
  const currentUserRole = currentOrganization?.role || "";

  const { members, isLoading: isLoadingMembers } = useTeamMembers(currentOrgId);
  const { invitations, isLoading: isLoadingInvitations } = useInvitations(currentOrgId);
  const { hasKeypair, isLoading: isLoadingKeypair, generateKeypair, isGenerating } =
    useRSAKeyPair();
  const {
    hasPendingShare,
    pendingShare,
    isLoadingPendingShare,
    completeKeyShare,
    isCompletingShare,
  } = useKeyShare(currentOrgId);

  // Auto-generate keypair if missing
  useEffect(() => {
    if (!isLoadingKeypair && !hasKeypair && currentOrgId) {
      const shouldGenerate = sessionStorage.getItem("keyvault-vault-key");
      if (shouldGenerate) {
        toast.info("Generating encryption keys...");
        generateKeypair();
      }
    }
  }, [isLoadingKeypair, hasKeypair, currentOrgId, generateKeypair]);

  // Auto-complete pending key share
  useEffect(() => {
    if (hasPendingShare && pendingShare && !isCompletingShare && currentOrgId) {
      toast.info("Finalizing access to organization...");
      completeKeyShare({ orgId: currentOrgId, shareId: pendingShare.id });
    }
  }, [hasPendingShare, pendingShare, isCompletingShare, currentOrgId, completeKeyShare]);

  const isLoading = isOrgLoading || isLoadingMembers;
  const pendingInvites = invitations.filter((inv) => inv.status === "PENDING");
  const pendingKeyShares = members.filter(
    (m) => !m.hasVaultKey && !m.hasPendingKeyShare
  );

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

      {/* Key Share Completion Alert */}
      {isCompletingShare && (
        <Alert>
          <Loader2 className="h-4 w-4 animate-spin" />
          <AlertDescription>
            Finalizing your access to this organization...
          </AlertDescription>
        </Alert>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
            <CardTitle className="text-sm font-medium">Pending Key Shares</CardTitle>
            <Key className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pendingKeyShares.length}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Members</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {members.filter((m) => m.hasVaultKey).length}
            </div>
            <p className="text-xs text-muted-foreground">With full access</p>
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
          {canInvite && (
            <TabsTrigger value="key-shares">
              Pending Key Shares ({pendingKeyShares.length})
            </TabsTrigger>
          )}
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

        {canInvite && (
          <TabsContent value="key-shares">
            <Card>
              <CardHeader>
                <CardTitle>Pending Key Shares</CardTitle>
                <CardDescription>
                  Complete key sharing for members who have accepted invitations
                </CardDescription>
              </CardHeader>
              <CardContent>
                <PendingKeySharesTable
                  members={members}
                  organizationId={currentOrgId}
                />
              </CardContent>
            </Card>
          </TabsContent>
        )}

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
