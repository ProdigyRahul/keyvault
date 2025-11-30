"use client";

import { useState, useEffect } from "react";
import { Loader2, UserPlus, Users, Mail, Activity, Shield, FolderLock, ClipboardList, Headphones, AlertTriangle } from "lucide-react";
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
import { getPlanDisplayName } from "@/lib/billing/plans";
import type { PlanType } from "@/lib/generated/prisma";

export default function TeamPage() {
  const router = useRouter();
  const { currentOrganization, isLoading: isOrgLoading } = useOrganization();
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const currentOrgId = currentOrganization?.id;
  const currentUserRole = currentOrganization?.role || "";

  // Get billing info for plan-based access control
  const { hasTeamPlan, plan, isLoading: isLoadingBilling, isOverMemberLimit, memberLimitStatus } = useBilling();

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

  // Check if organization is over member limit (downgrade scenario)
  if (isOverMemberLimit) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center min-h-[600px] p-4 md:p-6">
        <div className="max-w-xl w-full">
          <Card>
            <CardHeader className="text-center pb-4">
              <div className="mx-auto w-14 h-14 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
                <AlertTriangle className="h-7 w-7 text-destructive" />
              </div>
              <CardTitle className="text-2xl">Team Access Restricted</CardTitle>
              <CardDescription className="text-base">
                Your organization has more members than your current plan allows
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <Alert variant="destructive">
                <AlertTitle>Member limit exceeded</AlertTitle>
                <AlertDescription>
                  Your organization has {memberLimitStatus?.currentCount} members,
                  but your {getPlanDisplayName(plan as PlanType)} plan only allows {memberLimitStatus?.maxAllowed}.
                  Team features are unavailable until this is resolved.
                </AlertDescription>
              </Alert>

              <div className="space-y-2 text-sm text-muted-foreground">
                <p><strong>To restore access:</strong></p>
                <ul className="list-disc list-inside space-y-1">
                  <li>Upgrade to a plan that supports more members</li>
                  <li>Or ask the organization owner to remove members</li>
                </ul>
              </div>

              <Button
                size="lg"
                className="w-full"
                onClick={() => router.push("/dashboard/billing")}
              >
                View Upgrade Options
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Plan-based access control: Require team plan for team features
  if (!hasTeamPlan) {
    const teamFeatures = [
      {
        icon: Users,
        title: "Team Members",
        description: "Invite 3-25 members",
      },
      {
        icon: Shield,
        title: "Role-Based Access",
        description: "Full access control",
      },
      {
        icon: FolderLock,
        title: "Project Permissions",
        description: "Granular project access",
      },
      {
        icon: ClipboardList,
        title: "Audit Logs",
        description: "365-day retention",
      },
      {
        icon: Headphones,
        title: "Priority Support",
        description: "Fast response times",
      },
    ];

    return (
      <div className="flex flex-1 flex-col items-center justify-center min-h-[600px] p-4 md:p-6">
        <div className="max-w-xl w-full">
          <Card>
            <CardHeader className="text-center pb-4">
              <div className="mx-auto w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                <Users className="h-7 w-7 text-primary" />
              </div>
              <CardTitle className="text-2xl">Team Features</CardTitle>
              <CardDescription className="text-base">
                Collaborate with your team using advanced team management features
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-2 gap-3">
                {teamFeatures.map((feature) => (
                  <div
                    key={feature.title}
                    className="flex items-start gap-3 p-3 rounded-lg bg-muted/50 border"
                  >
                    <div className="p-2 rounded-md bg-primary/10 shrink-0">
                      <feature.icon className="h-4 w-4 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-sm">{feature.title}</p>
                      <p className="text-xs text-muted-foreground">{feature.description}</p>
                    </div>
                  </div>
                ))}
              </div>

              <Alert className="bg-primary/5 border-primary/20">
                <AlertTitle>Your current plan: {getPlanDisplayName(plan as PlanType)}</AlertTitle>
                <AlertDescription>
                  Upgrade to Pro or Team to unlock collaboration features and invite your teammates.
                </AlertDescription>
              </Alert>

              <div className="flex flex-col gap-3">
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => router.push("/dashboard/billing")}
                >
                  Start 14-Day Free Trial
                </Button>
                <p className="text-xs text-center text-muted-foreground">
                  Then $3/month. Cancel anytime.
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
            <div className="text-2xl font-bold">
              {members.length}
              {memberLimitStatus?.maxAllowed && memberLimitStatus.maxAllowed !== Infinity && (
                <span className="text-base font-normal text-muted-foreground">/{memberLimitStatus.maxAllowed}</span>
              )}
            </div>
            {memberLimitStatus?.maxAllowed && memberLimitStatus.maxAllowed !== Infinity && (
              <p className="text-xs text-muted-foreground">
                {members.length >= memberLimitStatus.maxAllowed ? "Limit reached" : "Available seats"}
              </p>
            )}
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
