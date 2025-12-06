"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Loader2, FolderOpen, Crown } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useBilling } from "@/hooks/use-billing";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { ProjectCard } from "@/components/projects/project-card";
import { CreateProjectModal } from "@/components/projects/create-project-modal";
import { useOrganization } from "@/contexts/organization-context";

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
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  environments: Environment[];
  _count?: {
    secrets: number;
  };
}

export default function ProjectsPage() {
  const queryClient = useQueryClient();
  const { currentOrganization, isLoading: isOrgLoading } = useOrganization();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null
  );

  const currentOrgId = currentOrganization?.id || null;
  const currentUserRole = currentOrganization?.role || "";
  const canCreateProject = currentUserRole === "OWNER" || currentUserRole === "ADMIN";

  // Fetch billing data to check plan limits
  const { data: billingData } = useBilling();
  const projectLimit = billingData?.limits?.maxProjects ?? Infinity;
  const currentProjectCount = billingData?.usage?.projects?.current ?? 0;
  const isAtProjectLimit = projectLimit !== Infinity && currentProjectCount >= projectLimit;

  // Fetch projects for current organization
  const {
    data: projectsData,
    isLoading,
    error,
  } = useQuery<{ projects: Project[] }>({
    queryKey: ["projects", currentOrgId],
    queryFn: async () => {
      if (!currentOrgId) return { projects: [] };
      const res = await fetch(`/api/projects?organizationId=${currentOrgId}&includeArchived=true`);
      if (!res.ok) throw new Error("Failed to fetch projects");
      return res.json();
    },
    enabled: !!currentOrgId,
  });

  const projects = projectsData?.projects || [];
  const activeProjects = projects.filter((p) => !p.isArchived);
  const archivedProjects = projects.filter((p) => p.isArchived);

  // Archive project mutation
  const archiveMutation = useMutation({
    mutationFn: async (projectId: string) => {
      const res = await fetch(`/api/projects/${projectId}/archive`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archive: true }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to archive project");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects", currentOrgId] });
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("Project archived successfully");
      setArchiveDialogOpen(false);
      setSelectedProjectId(null);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Delete project mutation
  const deleteMutation = useMutation({
    mutationFn: async (projectId: string) => {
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
      queryClient.invalidateQueries({ queryKey: ["projects", currentOrgId] });
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("Project deleted permanently");
      setDeleteDialogOpen(false);
      setSelectedProjectId(null);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Restore project mutation (unarchive)
  const restoreMutation = useMutation({
    mutationFn: async (projectId: string) => {
      const res = await fetch(`/api/projects/${projectId}/archive`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archive: false }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to restore project");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects", currentOrgId] });
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("Project restored successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const handleArchive = (projectId: string) => {
    setSelectedProjectId(projectId);
    setArchiveDialogOpen(true);
  };

  const handleDelete = (projectId: string) => {
    setSelectedProjectId(projectId);
    setDeleteDialogOpen(true);
  };

  const handleRestore = (projectId: string) => {
    restoreMutation.mutate(projectId);
  };

  const confirmArchive = () => {
    if (selectedProjectId) {
      archiveMutation.mutate(selectedProjectId);
    }
  };

  const confirmDelete = () => {
    if (selectedProjectId) {
      deleteMutation.mutate(selectedProjectId);
    }
  };

  // Separate loading state from missing org state
  const isLoadingState = isOrgLoading || isLoading;

  if (isLoadingState) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Handle missing organization case
  if (!currentOrgId) {
    return (
      <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="text-center space-y-4">
          <FolderOpen className="h-12 w-12 text-muted-foreground mx-auto" />
          <h3 className="text-lg font-semibold">No Organization Found</h3>
          <p className="text-muted-foreground max-w-md mx-auto">
            Your account doesn&apos;t have an organization. This shouldn&apos;t happen after onboarding.
            Please contact support or try refreshing the page.
          </p>
          <Button onClick={() => window.location.reload()} variant="outline">
            Refresh Page
          </Button>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="text-center">
          <p className="text-destructive">Failed to load projects</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">Projects</h1>
          <p className="text-muted-foreground mt-1">
            Manage your projects and secrets
          </p>
        </div>
        {canCreateProject && (
          isAtProjectLimit ? (
            <Button variant="outline" asChild>
              <Link href="/dashboard/billing">
                <Crown className="mr-2 h-4 w-4" />
                Upgrade to create more
              </Link>
            </Button>
          ) : (
            <Button onClick={() => setShowCreateModal(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Create project
            </Button>
          )
        )}
      </div>

      {/* Projects Tabs */}
      <Tabs defaultValue="active" className="w-full">
        <TabsList>
          <TabsTrigger value="active">
            Active ({activeProjects.length})
          </TabsTrigger>
          <TabsTrigger value="archived">
            Archived ({archivedProjects.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="active" className="mt-4">
          {activeProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 border-2 border-dashed rounded-lg">
              <FolderOpen className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">No projects yet</h3>
              <p className="text-muted-foreground text-center mb-6 max-w-md">
                {canCreateProject
                  ? "Create your first project to start organizing and securing your secrets."
                  : "No projects have been shared with you yet. Ask an admin to add you to a project."}
              </p>
              {canCreateProject && (
                isAtProjectLimit ? (
                  <Button variant="outline" asChild>
                    <Link href="/dashboard/billing">
                      <Crown className="mr-2 h-4 w-4" />
                      Upgrade to create projects
                    </Link>
                  </Button>
                ) : (
                  <Button onClick={() => setShowCreateModal(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Create your first project
                  </Button>
                )
              )}
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {activeProjects.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  onArchive={handleArchive}
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="archived" className="mt-4">
          {archivedProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 border-2 border-dashed rounded-lg">
              <FolderOpen className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">
                No archived projects
              </h3>
              <p className="text-muted-foreground text-center max-w-md">
                Archived projects will appear here. You can restore them or
                delete them permanently.
              </p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {archivedProjects.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  onRestore={handleRestore}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Create Project Modal */}
      {currentOrgId && (
        <CreateProjectModal
          open={showCreateModal}
          onOpenChange={setShowCreateModal}
          organizationId={currentOrgId}
        />
      )}

      {/* Archive Confirmation Dialog */}
      <AlertDialog open={archiveDialogOpen} onOpenChange={setArchiveDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive project?</AlertDialogTitle>
            <AlertDialogDescription>
              This project will be archived and hidden from the active list. You
              can restore it later from the Archived tab.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archiveMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmArchive}
              disabled={archiveMutation.isPending}
            >
              {archiveMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Archiving...
                </>
              ) : (
                "Archive"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete project permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the
              project and all associated secrets.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete permanently"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
