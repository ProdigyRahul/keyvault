"use client";

import { use } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Settings, ArrowLeft, Users, Shield, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProjectMembersTable } from "@/components/projects/project-members-table";
import { AddProjectMemberDialog } from "@/components/projects/add-project-member-dialog";
import { useProjectMembers } from "@/hooks/use-project-members";
import { useTeamMembers } from "@/hooks/use-team-members";
import { useOrganization } from "@/contexts/organization-context";

interface Project {
  id: string;
  name: string;
  description: string | null;
  organizationId: string;
}

export default function ProjectSettingsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const router = useRouter();
  const { data: session } = useSession();
  const { currentOrganization } = useOrganization();

  // Fetch project details
  const { 
    data: projectData, 
    isLoading: isProjectLoading,
    isError: isProjectError,
    error: projectError,
    refetch: refetchProject
  } = useQuery<Project>({
    queryKey: ["project", projectId],
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}`);
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const error: any = new Error(errorData.error || "Failed to fetch project");
        error.status = res.status; // Attach HTTP status to error
        throw error;
      }
      return res.json();
    },
  });

  // Fetch project members
  const {
    data: membersData,
    isLoading: isMembersLoading,
  } = useProjectMembers(projectId);

  // Fetch org members (for adding new members)
  const {
    members: orgMembers,
    isLoading: isOrgMembersLoading,
  } = useTeamMembers(currentOrganization?.id || "");

  // Check if current user can manage members
  const { data: userOrgData } = useQuery({
    queryKey: ["organization", currentOrganization?.id],
    queryFn: async () => {
      if (!currentOrganization?.id) return null;
      const res = await fetch(`/api/organizations/${currentOrganization.id}`);
      if (!res.ok) throw new Error("Failed to fetch organization");
      return res.json();
    },
    enabled: !!currentOrganization?.id,
  });

  const isLoading = isProjectLoading || isMembersLoading || isOrgMembersLoading;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Handle error state
  if (isProjectError) {
    const errorStatus = (projectError as any)?.status;
    const is404 = errorStatus === 404;
    
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center space-y-4">
          <div className="space-y-2">
            <p className="text-destructive font-medium text-xl">
              {is404 ? "Project not found" : "Failed to load project"}
            </p>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              {is404
                ? "You don't have access to this project, or it doesn't exist."
                : projectError instanceof Error
                ? projectError.message
                : "An unexpected error occurred. Please try again."}
            </p>
          </div>
          
          {is404 ? (
            <Button onClick={() => router.push("/dashboard/projects")} variant="outline">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Projects
            </Button>
          ) : (
            <Button onClick={() => refetchProject()} variant="outline">
              <RefreshCw className="mr-2 h-4 w-4" />
              Try Again
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (!projectData) {
    return (
      <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="text-center">
          <p className="text-destructive">Project not found</p>
        </div>
      </div>
    );
  }

  const orgRole = userOrgData?.role || currentOrganization?.role;
  const isOrgOwnerOrAdmin = orgRole === "OWNER" || orgRole === "ADMIN";
  
  // Check if user is project admin
  const userProjectMember = membersData?.members.find(
    (m) => m.userId === session?.user?.id
  );
  const isProjectAdmin = userProjectMember?.role === "ADMIN";
  
  const canManageMembers = isOrgOwnerOrAdmin || isProjectAdmin;

  const existingMemberIds = membersData?.members.map((m) => m.userId) || [];

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Button variant="ghost" size="icon" asChild>
          <Link href={`/dashboard/projects/${projectId}`}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-muted-foreground" />
            <h1 className="text-3xl font-bold">{projectData.name} Settings</h1>
          </div>
          <p className="text-muted-foreground mt-1">
            Manage project access and permissions
          </p>
        </div>
      </div>

      {/* Settings Tabs */}
      <Tabs defaultValue="members" className="w-full">
        <TabsList>
          <TabsTrigger value="members">
            <Users className="mr-2 h-4 w-4" />
            Members
          </TabsTrigger>
          <TabsTrigger value="general">
            <Settings className="mr-2 h-4 w-4" />
            General
          </TabsTrigger>
        </TabsList>

        <TabsContent value="members" className="mt-6 space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Project Members</CardTitle>
                  <CardDescription>
                    Manage who has access to this project. When no members are
                    explicitly added, all organization members can access this
                    project.
                  </CardDescription>
                </div>
                {canManageMembers && (
                  <AddProjectMemberDialog
                    projectId={projectId}
                    orgMembers={orgMembers.map((m) => ({
                      id: m.id,
                      userId: m.userId,
                      role: m.role,
                      user: {
                        id: m.userId,
                        name: m.name,
                        email: m.email,
                        image: m.image || null,
                      },
                    }))}
                    existingMemberIds={existingMemberIds}
                    currentUserId={session?.user?.id || ""}
                  />
                )}
              </div>
            </CardHeader>
            <CardContent>
              {membersData && (
                <ProjectMembersTable
                  members={membersData.members}
                  projectId={projectId}
                  canManage={canManageMembers}
                  currentUserId={session?.user?.id || ""}
                />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-muted-foreground" />
                <CardTitle>Access Control</CardTitle>
              </div>
              <CardDescription>
                Understand how project access works
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <h4 className="font-medium">Role Hierarchy</h4>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li>
                    <strong>Organization OWNER/ADMIN:</strong> Always have full
                    access to all projects
                  </li>
                  <li>
                    <strong>Project ADMIN:</strong> Full access + can manage
                    project members
                  </li>
                  <li>
                    <strong>Project MEMBER:</strong> Can read and write secrets
                  </li>
                  <li>
                    <strong>Project VIEWER:</strong> Can only view secrets
                    (read-only)
                  </li>
                </ul>
              </div>
              <div className="space-y-2">
                <h4 className="font-medium">Access Behavior</h4>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li>
                    • If no project members are set, all organization members
                    can access
                  </li>
                  <li>
                    • Once you add specific members, only those members (and
                    org admins) can access
                  </li>
                  <li>
                    • You can further restrict access at the environment level
                  </li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="general" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>General Settings</CardTitle>
              <CardDescription>
                Project name and description (coming soon)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-sm text-muted-foreground">
                Additional project settings will be available here in the
                future.
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
