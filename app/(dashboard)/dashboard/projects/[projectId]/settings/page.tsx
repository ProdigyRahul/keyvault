"use client";

import { use, useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  Settings,
  ArrowLeft,
  Users,
  Shield,
  RefreshCw,
  Edit,
  Trash2,
  AlertTriangle,
  Package,
  Pencil,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import { toast } from "sonner";
import { z } from "zod";
import {
  useCheckPendingProjectKeyShare,
  useCompleteProjectKeyShare,
} from "@/hooks/use-project-key-share";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ColorPicker } from "@/components/ui/color-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ProjectMembersTable } from "@/components/projects/project-members-table";
import { AddProjectMemberDialog } from "@/components/projects/add-project-member-dialog";
import { useProjectMembers } from "@/hooks/use-project-members";
import { useTeamMembers } from "@/hooks/use-team-members";
import { useOrganization } from "@/contexts/organization-context";
import { useBreadcrumb } from "@/contexts/breadcrumb-context";

interface Project {
  id: string;
  name: string;
  description: string | null;
  organizationId: string;
  environments?: {
    id: string;
    name: string;
    color: string;
    _count?: {
      secrets: number;
    };
  }[];
}

const projectUpdateSchema = z.object({
  name: z
    .string()
    .min(3, "Name must be at least 3 characters")
    .max(50, "Name must be less than 50 characters"),
  description: z
    .string()
    .max(200, "Description must be less than 200 characters")
    .optional(),
});

export default function ProjectSettingsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const { currentOrganization, switchOrganization, isSwitchingOrg } = useOrganization();
  const queryClient = useQueryClient();
  const { setBreadcrumb } = useBreadcrumb();

  // Get initial tab from URL query parameter
  const initialTab = searchParams.get("tab") === "members" ? "members" : "general";

  // State for edit dialog
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editErrors, setEditErrors] = useState<{
    name?: string;
    description?: string;
  }>({});

  // State for delete dialog
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  // State for environment edit dialog
  const [isEditEnvDialogOpen, setIsEditEnvDialogOpen] = useState(false);
  const [editingEnv, setEditingEnv] = useState<{
    id: string;
    name: string;
    color: string;
  } | null>(null);
  const [editEnvName, setEditEnvName] = useState("");
  const [editEnvColor, setEditEnvColor] = useState("");
  const [editEnvErrors, setEditEnvErrors] = useState<{ name?: string }>({});

  // Track if project has ever been in a matched state (for history-aware auto-sync)
  const hasEverMatched = useRef(false);

  // Check for pending project key shares and auto-complete
  const { data: pendingShare } = useCheckPendingProjectKeyShare(projectId);
  const completeShare = useCompleteProjectKeyShare();

  // Use ref to avoid re-running effect when mutation object identity changes
  const completeShareRef = useRef(completeShare);
  useEffect(() => {
    completeShareRef.current = completeShare;
  });

  // Auto-complete pending key shares
  useEffect(() => {
    const mutation = completeShareRef.current;
    if (pendingShare && !mutation.isPending) {
      mutation.mutate({
        projectId,
        shareId: pendingShare.id,
        rsaWrappedProjectKeyB64: pendingShare.rsaWrappedProjectKeyB64,
      });
    }
  }, [pendingShare, projectId]);

  // Helper to get placeholder project data from cache
  const getPlaceholderProject = (): Project | undefined => {
    const projectsData = queryClient.getQueryData<{ projects: Project[] }>([
      "projects",
      currentOrganization?.id,
    ]);
    return projectsData?.projects.find((p) => p.id === projectId);
  };

  // Fetch project details
  const {
    data: projectData,
    isLoading: isProjectLoading,
    isError: isProjectError,
    error: projectError,
    refetch: refetchProject,
  } = useQuery<Project>({
    queryKey: ["project", projectId],
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}`);
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const error = new Error(
          errorData.error || "Failed to fetch project"
        ) as Error & { status?: number };
        error.status = res.status; // Attach HTTP status to error
        throw error;
      }
      return res.json();
    },
    placeholderData: getPlaceholderProject,
  });

  // Set breadcrumb label when project loads
  useEffect(() => {
    if (projectData) {
      setBreadcrumb(projectId, projectData.name);
    }
  }, [projectData, projectId, setBreadcrumb]);

  // Auto-sync org to match project's org (history-aware: only on initial mismatch)
  useEffect(() => {
    // Guard: Skip during active org switch
    if (isSwitchingOrg) {
      return;
    }

    if (!projectData?.organizationId || !currentOrganization?.id) {
      return;
    }

    const isMatch = projectData.organizationId === currentOrganization.id;

    // Track if we've ever been in a matched state
    if (isMatch) {
      if (!hasEverMatched.current) {
        hasEverMatched.current = true;
      }
      return;
    }

    // Mismatch detected
    if (!hasEverMatched.current) {
      // CASE: Never matched before (deep-link/unlock scenario)
      switchOrganization(projectData.organizationId);
    }
    // CASE: Was matched before, now mismatched (user switched away)
    // Do NOT call switchOrganization here - respect user's manual switch
  }, [projectData?.organizationId, currentOrganization?.id, switchOrganization, isSwitchingOrg]);

  // Reset hasEverMatched when projectId changes
  useEffect(() => {
    hasEverMatched.current = false;
  }, [projectId]);

  // Fetch project members
  const { data: membersData, isLoading: isMembersLoading } =
    useProjectMembers(projectId);

  // Fetch org members (for adding new members)
  const { members: orgMembers, isLoading: isOrgMembersLoading } =
    useTeamMembers(currentOrganization?.id || "");

  // Fetch environments (for environment selection in add member dialog)
  const { data: environments } = useQuery<
    Array<{ id: string; name: string; color: string }>
  >({
    queryKey: ["project-environments", projectId],
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}/environments`);
      if (!res.ok) throw new Error("Failed to fetch environments");
      const data = await res.json();
      return data.environments || [];
    },
    enabled: !!projectId,
  });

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

  // Update project mutation
  const updateProjectMutation = useMutation({
    mutationFn: async (data: { name: string; description?: string }) => {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to update project");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("Project updated successfully");
      setIsEditDialogOpen(false);
      setEditErrors({});
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update project");
    },
  });

  // Delete project mutation
  const deleteProjectMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to delete project");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success("Project deleted successfully");
      router.push("/dashboard/projects");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to delete project");
    },
  });

  // Update environment mutation
  const updateEnvironmentMutation = useMutation({
    mutationFn: async (data: {
      envId: string;
      name: string;
      color: string;
    }) => {
      const res = await fetch(`/api/environments/${data.envId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: data.name, color: data.color }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to update environment");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success("Environment updated successfully");
      setIsEditEnvDialogOpen(false);
      setEditingEnv(null);
      setEditEnvErrors({});
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update environment");
    },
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
    const errorStatus = (projectError as Error & { status?: number })?.status;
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
            <Button
              onClick={() => router.push("/dashboard/projects")}
              variant="outline"
            >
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

  // Handler for opening edit dialog
  const handleOpenEditDialog = () => {
    if (projectData) {
      setEditName(projectData.name);
      setEditDescription(projectData.description || "");
      setEditErrors({});
      setIsEditDialogOpen(true);
    }
  };

  // Handler for submitting edit form
  const handleSubmitEdit = () => {
    setEditErrors({});

    const result = projectUpdateSchema.safeParse({
      name: editName,
      description: editDescription || undefined,
    });

    if (!result.success) {
      const errors: { name?: string; description?: string } = {};
      result.error.issues.forEach((err) => {
        if (err.path[0] === "name") errors.name = err.message;
        if (err.path[0] === "description") errors.description = err.message;
      });
      setEditErrors(errors);
      return;
    }

    updateProjectMutation.mutate({
      name: editName,
      description: editDescription || undefined,
    });
  };

  // Handler for confirming delete
  const handleConfirmDelete = () => {
    if (deleteConfirmText === projectData?.name) {
      deleteProjectMutation.mutate();
    }
  };

  // Handler for opening environment edit dialog
  const handleOpenEditEnvDialog = (env: {
    id: string;
    name: string;
    color: string;
  }) => {
    setEditingEnv(env);
    setEditEnvName(env.name);
    setEditEnvColor(env.color);
    setEditEnvErrors({});
    setIsEditEnvDialogOpen(true);
  };

  // Handler for submitting environment edit
  const handleSubmitEnvEdit = () => {
    setEditEnvErrors({});

    if (
      !editEnvName.trim() ||
      editEnvName.length < 1 ||
      editEnvName.length > 30
    ) {
      setEditEnvErrors({ name: "Name must be between 1 and 30 characters" });
      return;
    }

    if (!editingEnv) return;

    updateEnvironmentMutation.mutate({
      envId: editingEnv.id,
      name: editEnvName,
      color: editEnvColor,
    });
  };

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      {/* Header */}
      <div className="space-y-1 mb-6">
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="text-muted-foreground">Manage access and permissions</p>
      </div>

      {/* Settings Tabs */}
      <Tabs defaultValue={initialTab} className="w-full">
        <TabsList>
          <TabsTrigger value="general">
            <Settings className="mr-2 h-4 w-4" />
            General
          </TabsTrigger>
          {canManageMembers && (
            <TabsTrigger value="members">
              <Users className="mr-2 h-4 w-4" />
              Members
            </TabsTrigger>
          )}
        </TabsList>

        {canManageMembers && (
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
                    environments={environments || []}
                  />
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
                  <div>
                    <CardTitle>Access Control</CardTitle>
                    <CardDescription>
                      Understand how project access works
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <h4 className="font-medium">Role Hierarchy</h4>
                  <ul className="space-y-2 text-sm text-muted-foreground">
                    <li>
                      • <strong>Organization OWNER/ADMIN:</strong> Always have
                      full access to all projects
                    </li>
                    <li>
                      • <strong>Project ADMIN:</strong> Full access + can manage
                      project members
                    </li>
                    <li>
                      • <strong>Project MEMBER:</strong> Can read and write
                      secrets
                    </li>
                    <li>
                      • <strong>Project VIEWER:</strong> Can only view secrets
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
                      • Once you add specific members, only those members (and org
                      admins) can access
                    </li>
                    <li>
                      • You can further restrict access at the environment level
                    </li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="general" className="mt-6 space-y-6">
          {/* Project Information */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Project Information</CardTitle>
                  <CardDescription>
                    Basic details about your project
                  </CardDescription>
                </div>
                {canManageMembers && (
                  <Dialog
                    open={isEditDialogOpen}
                    onOpenChange={setIsEditDialogOpen}
                  >
                    <DialogTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleOpenEditDialog}
                      >
                        <Edit className="mr-2 h-4 w-4" />
                        Edit
                      </Button>
                    </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Edit Project</DialogTitle>
                      <DialogDescription>
                        Update your project name and description
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label htmlFor="edit-name">
                          Project Name{" "}
                          <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="edit-name"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="My Project"
                          className={
                            editErrors.name ? "border-destructive" : ""
                          }
                        />
                        {editErrors.name && (
                          <p className="text-sm text-destructive">
                            {editErrors.name}
                          </p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="edit-description">Description</Label>
                        <Textarea
                          id="edit-description"
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          placeholder="A brief description of your project"
                          rows={3}
                          className={
                            editErrors.description ? "border-destructive" : ""
                          }
                        />
                        {editErrors.description && (
                          <p className="text-sm text-destructive">
                            {editErrors.description}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {editDescription.length}/200 characters
                        </p>
                      </div>
                    </div>
                    <DialogFooter>
                      <Button
                        variant="outline"
                        onClick={() => setIsEditDialogOpen(false)}
                        disabled={updateProjectMutation.isPending}
                      >
                        Cancel
                      </Button>
                      <Button
                        onClick={handleSubmitEdit}
                        disabled={updateProjectMutation.isPending}
                      >
                        {updateProjectMutation.isPending ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          "Save Changes"
                        )}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="text-muted-foreground">Name</Label>
                <p className="text-lg font-medium mt-1">{projectData.name}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Description</Label>
                <p className="text-sm mt-1">
                  {projectData.description || (
                    <span className="text-muted-foreground italic">
                      No description provided
                    </span>
                  )}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Environments */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Package className="h-5 w-5 text-muted-foreground" />
                <div>
                  <CardTitle>Environments</CardTitle>
                  <CardDescription>
                    Manage different deployment environments for this project
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {projectData.environments &&
              projectData.environments.length > 0 ? (
                <div className="space-y-3">
                  {projectData.environments.map((env) => (
                    <div
                      key={env.id}
                      className="flex items-center justify-between p-3 border rounded-lg hover:bg-accent/50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: env.color }}
                        />
                        <span className="font-medium">{env.name}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant="secondary">
                          {env._count?.secrets || 0} secrets
                        </Badge>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenEditEnvDialog(env)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No environments found
                </p>
              )}
            </CardContent>
          </Card>

          {/* Environment Edit Dialog */}
          <Dialog
            open={isEditEnvDialogOpen}
            onOpenChange={setIsEditEnvDialogOpen}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Edit Environment</DialogTitle>
                <DialogDescription>
                  Update the environment name and color
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="env-name">
                    Environment Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="env-name"
                    value={editEnvName}
                    onChange={(e) => setEditEnvName(e.target.value)}
                    placeholder="Production"
                    className={editEnvErrors.name ? "border-destructive" : ""}
                  />
                  {editEnvErrors.name && (
                    <p className="text-sm text-destructive">
                      {editEnvErrors.name}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="env-color">Color</Label>
                  <ColorPicker
                    value={editEnvColor}
                    onChange={setEditEnvColor}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsEditEnvDialogOpen(false);
                    setEditingEnv(null);
                    setEditEnvErrors({});
                  }}
                  disabled={updateEnvironmentMutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSubmitEnvEdit}
                  disabled={updateEnvironmentMutation.isPending}
                >
                  {updateEnvironmentMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Save Changes"
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Danger Zone */}
          {canManageMembers && (
            <Card className="border-destructive">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-destructive" />
                  <div>
                    <CardTitle className="text-destructive">
                      Danger Zone
                    </CardTitle>
                    <CardDescription>
                      Irreversible and destructive actions
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    Deleting this project will permanently remove all secrets,
                    environments, and configurations. This action cannot be
                    undone.
                  </AlertDescription>
                </Alert>

                <AlertDialog
                  open={isDeleteDialogOpen}
                  onOpenChange={setIsDeleteDialogOpen}
                >
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive">
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete Project
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        Are you absolutely sure?
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        This will permanently delete the{" "}
                        <strong>{projectData.name}</strong> project and remove all
                        associated data including secrets, environments, and
                        access configurations.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="space-y-2">
                      <Label htmlFor="delete-confirm">
                        Type <strong>{projectData.name}</strong> to confirm
                      </Label>
                      <Input
                        id="delete-confirm"
                        value={deleteConfirmText}
                        onChange={(e) => setDeleteConfirmText(e.target.value)}
                        placeholder="Project name"
                      />
                    </div>
                    <AlertDialogFooter>
                      <AlertDialogCancel
                        onClick={() => {
                          setDeleteConfirmText("");
                          setIsDeleteDialogOpen(false);
                        }}
                        disabled={deleteProjectMutation.isPending}
                      >
                        Cancel
                      </AlertDialogCancel>
                      <Button
                        variant="destructive"
                        onClick={handleConfirmDelete}
                        disabled={
                          deleteConfirmText !== projectData.name ||
                          deleteProjectMutation.isPending
                        }
                      >
                        {deleteProjectMutation.isPending ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Deleting...
                          </>
                        ) : (
                          <>
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete Project
                          </>
                        )}
                      </Button>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
