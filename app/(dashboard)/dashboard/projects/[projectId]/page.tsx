"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Plus, Upload, ArrowLeft } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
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

  // Fetch project details
  const { data: project, isLoading } = useQuery<Project>({
    queryKey: ["project", projectId],
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}`);
      if (!res.ok) throw new Error("Failed to fetch project");
      return res.json();
    },
  });

  const environments = project?.environments || [];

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
    onSuccess: (_, secretId) => {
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
  if (project && !selectedEnvId && environments.length > 0) {
    setSelectedEnvId(environments[0].id);
  }

  const handleEditSecret = (secret: Secret) => {
    setSelectedSecret(secret);
    setShowEditModal(true);
  };

  const handleDeleteSecret = (secretId: string) => {
    // Find the secret to get its key for confirmation dialog
    const secret = selectedSecret;
    if (!secret) {
      // If we can't find the secret, just use the ID
      setSecretToDelete({ id: secretId, key: "this secret", environmentId: "" });
    } else {
      setSecretToDelete({
        id: secretId,
        key: secret.key,
        environmentId: secret.environmentId,
      });
    }
    setShowDeleteDialog(true);
  };

  const confirmDelete = () => {
    if (secretToDelete) {
      deleteSecretMutation.mutate(secretToDelete.id);
    }
  };

  if (isLoading || !project) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4 space-y-6">
      {/* Back Button */}
      <Link href="/dashboard/projects">
        <Button variant="ghost" size="sm" className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back to projects
        </Button>
      </Link>

      {/* Project Header */}
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">{project.name}</h1>
        {project.description && (
          <p className="text-muted-foreground">{project.description}</p>
        )}
        <div className="flex flex-wrap gap-2 mt-4">
          {environments.map((env) => (
            <Badge
              key={env.id}
              variant="secondary"
              style={{
                backgroundColor: `${env.color}20`,
                color: env.color,
                borderColor: env.color,
              }}
              className="border"
            >
              {env.name}
            </Badge>
          ))}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-2">
        <Button onClick={() => setShowCreateModal(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add secret
        </Button>
        <Button variant="outline" onClick={() => setShowImportModal(true)}>
          <Upload className="mr-2 h-4 w-4" />
          Import .env
        </Button>
      </div>

      {/* Environment Tabs with Secrets */}
      <Tabs
        value={selectedEnvId || undefined}
        onValueChange={setSelectedEnvId}
        className="w-full"
      >
        <TabsList>
          {environments.map((env) => (
            <TabsTrigger key={env.id} value={env.id}>
              <Badge
                variant="secondary"
                style={{
                  backgroundColor: `${env.color}20`,
                  color: env.color,
                  borderColor: env.color,
                }}
                className="border mr-2"
              >
                {env.name}
              </Badge>
            </TabsTrigger>
          ))}
        </TabsList>

        {environments.map((env) => (
          <TabsContent key={env.id} value={env.id} className="mt-6">
            <SecretsTable
              projectId={projectId}
              organizationId={project.organizationId}
              environmentId={env.id}
              environmentName={env.name}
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
              Are you sure you want to delete <strong>{secretToDelete?.key}</strong>?
              This action cannot be undone.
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
  );
}
