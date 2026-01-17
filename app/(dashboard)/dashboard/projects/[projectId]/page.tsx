"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Plus, Upload, RefreshCw, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useBreadcrumb } from "@/contexts/breadcrumb-context";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SecretsTable } from "@/components/secrets/secrets-table";
import { CreateSecretModal } from "@/components/secrets/create-secret-modal";
import { EditSecretModal } from "@/components/secrets/edit-secret-modal";
import { ImportEnvModal } from "@/components/secrets/import-env-modal";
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
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { EnvironmentSettingsDialog } from "@/components/environments/environment-settings-dialog";
import { useProjectMembers } from "@/hooks/use-project-members";
import { useSession } from "@/lib/auth-client";
import { useOrganization } from "@/contexts/organization-context";
import {
  useCheckPendingProjectKeyShare,
  useCompleteProjectKeyShare,
} from "@/hooks/use-project-key-share";

interface Environment {
  id: string;
  name: string;
  color: string;
}

interface Project {
  id: string;
  name: string;
  description: string | null;
  organizationId: string;
  environments: Environment[];
}

interface Secret {
  id: string;
  key: string;
  encryptedValue: string;
  encryptedValueIV: string;
  projectId: string;
  environmentId: string;
}

export default function ProjectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { setBreadcrumb } = useBreadcrumb();
  const { data: session } = useSession();
  const { currentOrganization, switchOrganization, isSwitchingOrg } = useOrganization();
  const projectId = params.projectId as string;
  const [selectedEnvId, setSelectedEnvId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [selectedSecret, setSelectedSecret] = useState<Secret | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [secretToDelete, setSecretToDelete] = useState<{
    id: string;
    key: string;
    environmentId: string;
  } | null>(null);

  // Track if project has ever been in a matched state (for history-aware auto-sync)
  const hasEverMatched = useRef(false);

  // Helper to get placeholder project data from cache
  const getPlaceholderProject = (): Project | undefined => {
    const projectsData = queryClient.getQueryData<{ projects: Project[] }>([
      "projects",
      currentOrganization?.id,
    ]);
    return projectsData?.projects.find((p) => p.id === projectId);
  };

  // Fetch project details
  const { data: project, isLoading, isError, error, refetch } = useQuery<Project>({
    queryKey: ["project", projectId],
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}`);
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const error = new Error(errorData.error || "Failed to fetch project") as Error & { status?: number };
        error.status = res.status; // Attach HTTP status to error
        throw error;
      }
      return res.json();
    },
    placeholderData: getPlaceholderProject,
  });

  // Fetch project members (for environment settings)
  const { data: projectMembersData } = useProjectMembers(projectId);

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

  // Set breadcrumb label when project loads
  useEffect(() => {
    if (project) {
      setBreadcrumb(projectId, project.name);
    }
  }, [project, projectId, setBreadcrumb]);

  // Auto-sync org to match project's org (history-aware: only on initial mismatch)
  useEffect(() => {
    // Guard: Skip during active org switch
    if (isSwitchingOrg) {
      return;
    }

    if (!project?.organizationId || !currentOrganization?.id) {
      return;
    }

    const isMatch = project.organizationId === currentOrganization.id;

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
      switchOrganization(project.organizationId);
    }
    // CASE: Was matched before, now mismatched (user switched away)
    // Do NOT call switchOrganization here - respect user's manual switch
  }, [project?.organizationId, currentOrganization?.id, switchOrganization, isSwitchingOrg]);

  // Reset hasEverMatched when projectId changes
  useEffect(() => {
    hasEverMatched.current = false;
  }, [projectId]);

  const environments = useMemo(() => project?.environments ?? [], [project?.environments]);

  // Check if current user can manage environment access
  const orgRole = currentOrganization?.role;
  const isOrgOwnerOrAdmin = orgRole === "OWNER" || orgRole === "ADMIN";
  const userProjectMember = projectMembersData?.members.find(
    (m) => m.userId === session?.user?.id
  );
  const isProjectAdmin = userProjectMember?.role === "ADMIN";
  const canManageEnvironments = isOrgOwnerOrAdmin || isProjectAdmin;

  // Delete secret mutation
  const deleteSecretMutation = useMutation({
    mutationFn: async (secretId: string) => {
      const res = await fetch(`/api/secrets/${secretId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to delete secret");
      }

      return res.json();
    },
    onSuccess: () => {
      // Invalidate secrets query
      queryClient.invalidateQueries({
        queryKey: ["secrets", projectId],
      });
      toast.success("Secret deleted successfully");
      setShowDeleteDialog(false);
      setSecretToDelete(null);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Set default environment when project loads
  useEffect(() => {
    if (project && !selectedEnvId && environments.length > 0) {
      // Defer state update to avoid setState during render cascade
      const frame = requestAnimationFrame(() => {
        setSelectedEnvId(environments[0].id);
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [project, selectedEnvId, environments]);

  const handleEditSecret = (secret: Secret) => {
    setSelectedSecret(secret);
    setShowEditModal(true);
  };

  const handleDeleteSecret = (secret: Secret) => {
    setSecretToDelete({
      id: secret.id,
      key: secret.key,
      environmentId: secret.environmentId,
    });
    setShowDeleteDialog(true);
  };

  const confirmDelete = () => {
    if (secretToDelete) {
      deleteSecretMutation.mutate(secretToDelete.id);
    }
  };

  // Show spinner only during actual loading
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Handle error state
  if (isError) {
    const errorStatus = (error as Error & { status?: number })?.status;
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
                : error instanceof Error
                ? error.message
                : "An unexpected error occurred. Please try again."}
            </p>
          </div>

          {is404 ? (
            <Button onClick={() => router.push("/dashboard/projects")} variant="outline">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Projects
            </Button>
          ) : (
            <Button onClick={() => refetch()} variant="outline">
              <RefreshCw className="mr-2 h-4 w-4" />
              Try Again
            </Button>
          )}
        </div>
      </div>
    );
  }

  // Handle empty state (defensive)
  if (!project) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <p className="text-muted-foreground">Project not found</p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      <div className="space-y-6">
        {/* Project Header */}
        <div className="space-y-3">
          <h1 className="text-3xl font-bold tracking-tight">{project.name}</h1>
          {project.description && (
            <p className="text-muted-foreground text-lg">{project.description}</p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3">
          <Button onClick={() => setShowCreateModal(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Add secrets
          </Button>
          <Button variant="outline" onClick={() => setShowImportModal(true)}>
            <Upload className="mr-2 h-4 w-4" />
            Import .env
          </Button>
          {canManageEnvironments && (
            <Button variant="outline" asChild>
              <Link href={`/dashboard/projects/${projectId}/settings`}>
                Manage Access
              </Link>
            </Button>
          )}
        </div>

        {/* Environment Tabs with Secrets */}
        <Tabs
          value={selectedEnvId || undefined}
          onValueChange={setSelectedEnvId}
          className="w-full"
        >
          <div className="flex items-center gap-2">
            <TabsList>
              {environments.map((env) => (
                <TabsTrigger key={env.id} value={env.id} className="gap-2">
                  <div
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: env.color }}
                  />
                  {env.name}
                </TabsTrigger>
              ))}
            </TabsList>
            {selectedEnvId && canManageEnvironments && (
              <EnvironmentSettingsDialog
                environmentId={selectedEnvId}
                environmentName={
                  environments.find((e) => e.id === selectedEnvId)?.name || ""
                }
                environmentColor={
                  environments.find((e) => e.id === selectedEnvId)?.color || ""
                }
                projectMembers={projectMembersData?.members || []}
                canManage={canManageEnvironments}
                currentUserId={session?.user?.id || ""}
              />
            )}
          </div>

          {environments.map((env) => (
            <TabsContent key={env.id} value={env.id} className="mt-6">
              <SecretsTable
                projectId={projectId}
                organizationId={project.organizationId}
                environmentId={env.id}
                environmentName={env.name}
                projectName={project.name}
                onEdit={handleEditSecret}
                onDelete={handleDeleteSecret}
              />
            </TabsContent>
          ))}
        </Tabs>

        {/* Create Secret Modal */}
        <CreateSecretModal
          open={showCreateModal}
          onOpenChange={setShowCreateModal}
          projectId={projectId}
          organizationId={project.organizationId}
          environments={environments}
          defaultEnvironmentId={selectedEnvId || undefined}
        />

        {/* Edit Secret Modal */}
        <EditSecretModal
          open={showEditModal}
          onOpenChange={setShowEditModal}
          secret={selectedSecret}
          projectId={projectId}
          organizationId={project.organizationId}
          environments={environments}
        />

        {/* Import .env Modal */}
        <ImportEnvModal
          open={showImportModal}
          onOpenChange={setShowImportModal}
          projectId={projectId}
          organizationId={project.organizationId}
          environments={environments}
          defaultEnvironmentId={selectedEnvId || undefined}
        />

        {/* Delete Secret Confirmation Dialog */}
        <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete secret?</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete{" "}
                <strong>{secretToDelete?.key}</strong>? This action cannot be
                undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleteSecretMutation.isPending}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={confirmDelete}
                disabled={deleteSecretMutation.isPending}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleteSecretMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  "Delete"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
