"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  Eye,
  EyeOff,
  Copy,
  MoreVertical,
  Pencil,
  Trash2,
  Search,
} from "lucide-react";
import { toast } from "sonner";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { unwrapProjectVaultKey } from "@/lib/projects/crypto";
import { decryptSecret } from "@/lib/secrets/crypto";

interface Secret {
  id: string;
  key: string;
  encryptedValue: string;
  encryptedValueIV: string;
  projectId: string;
  environmentId: string;
  updatedAt: string;
  createdAt: string;
}

interface SecretsTableProps {
  projectId: string;
  organizationId: string;
  environmentId: string;
  environmentName: string;
  onEdit?: (secret: Secret) => void;
  onDelete?: (secretId: string) => void;
}

export function SecretsTable({
  projectId,
  organizationId,
  environmentId,
  environmentName,
  onEdit,
  onDelete,
}: SecretsTableProps) {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [revealedSecrets, setRevealedSecrets] = useState<Map<string, string>>(
    new Map()
  );

  // Fetch secrets for this environment
  const { data: secretsData, isLoading } = useQuery<{ secrets: Secret[] }>({
    queryKey: ["secrets", projectId, environmentId],
    queryFn: async () => {
      const res = await fetch(
        `/api/secrets?projectId=${projectId}&environmentId=${environmentId}`
      );
      if (!res.ok) throw new Error("Failed to fetch secrets");
      return res.json();
    },
  });

  const secrets = secretsData?.secrets || [];

  // Filter secrets by search query
  const filteredSecrets = secrets.filter((secret) =>
    secret.key.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Reveal secret mutation
  const revealMutation = useMutation({
    mutationFn: async (secretId: string) => {
      // Fetch the secret with encrypted value
      const res = await fetch(`/api/secrets/${secretId}`);
      if (!res.ok) throw new Error("Failed to fetch secret");
      const secret = await res.json();

      // Get org vault key from sessionStorage
      const orgVaultKey = sessionStorage.getItem(
        `keyvault-org-vault-key-${organizationId}`
      );
      if (!orgVaultKey) {
        throw new Error("Organization vault not unlocked");
      }

      // Get project vault key (would need wrappedProjectVaultKey and IV from project)
      // For now, we'll fetch the project to get these
      const projectRes = await fetch(`/api/projects/${projectId}`);
      if (!projectRes.ok) throw new Error("Failed to fetch project");
      const project = await projectRes.json();

      const projectVaultKey = await unwrapProjectVaultKey(
        project.wrappedProjectVaultKey,
        project.wrappedProjectVaultKeyIV,
        orgVaultKey,
        organizationId,
        projectId
      );

      // Decrypt the secret
      const plaintext = await decryptSecret(
        secret.encryptedValue,
        secret.encryptedValueIV,
        projectVaultKey,
        {
          orgId: organizationId,
          projectId,
          envId: environmentId,
          secretId,
        }
      );

      return { secretId, plaintext };
    },
    onSuccess: ({ secretId, plaintext }) => {
      setRevealedSecrets((prev) => new Map(prev).set(secretId, plaintext));
      // Update lastAccessedAt
      queryClient.invalidateQueries({
        queryKey: ["secrets", projectId, environmentId],
      });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Copy secret mutation (without revealing)
  const copyMutation = useMutation({
    mutationFn: async (secretId: string) => {
      // Same decryption logic as reveal
      const res = await fetch(`/api/secrets/${secretId}`);
      if (!res.ok) throw new Error("Failed to fetch secret");
      const secret = await res.json();

      const orgVaultKey = sessionStorage.getItem(
        `keyvault-org-vault-key-${organizationId}`
      );
      if (!orgVaultKey) {
        throw new Error("Organization vault not unlocked");
      }

      const projectRes = await fetch(`/api/projects/${projectId}`);
      if (!projectRes.ok) throw new Error("Failed to fetch project");
      const project = await projectRes.json();

      const projectVaultKey = await unwrapProjectVaultKey(
        project.wrappedProjectVaultKey,
        project.wrappedProjectVaultKeyIV,
        orgVaultKey,
        organizationId,
        projectId
      );

      const plaintext = await decryptSecret(
        secret.encryptedValue,
        secret.encryptedValueIV,
        projectVaultKey,
        {
          orgId: organizationId,
          projectId,
          envId: environmentId,
          secretId,
        }
      );

      return { plaintext, key: secret.key };
    },
    onSuccess: ({ plaintext, key }) => {
      navigator.clipboard.writeText(plaintext);
      toast.success(`${key} copied to clipboard`);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const handleReveal = (secretId: string) => {
    if (revealedSecrets.has(secretId)) {
      // Hide the secret
      setRevealedSecrets((prev) => {
        const newMap = new Map(prev);
        newMap.delete(secretId);
        return newMap;
      });
    } else {
      // Reveal the secret
      revealMutation.mutate(secretId);
    }
  };

  const handleCopy = (secretId: string) => {
    copyMutation.mutate(secretId);
  };

  const handleCopyKeyValue = async (secret: Secret) => {
    try {
      // Decrypt the secret value
      const orgVaultKey = sessionStorage.getItem(
        `keyvault-org-vault-key-${organizationId}`
      );
      if (!orgVaultKey) {
        toast.error("Organization vault not unlocked");
        return;
      }

      const res = await fetch(`/api/secrets/${secret.id}`);
      if (!res.ok) throw new Error("Failed to fetch secret");
      const secretData = await res.json();

      const projectRes = await fetch(`/api/projects/${projectId}`);
      if (!projectRes.ok) throw new Error("Failed to fetch project");
      const project = await projectRes.json();

      const projectVaultKey = await unwrapProjectVaultKey(
        project.wrappedProjectVaultKey,
        project.wrappedProjectVaultKeyIV,
        orgVaultKey,
        organizationId,
        projectId
      );

      const plaintext = await decryptSecret(
        secretData.encryptedValue,
        secretData.encryptedValueIV,
        projectVaultKey,
        {
          orgId: organizationId,
          projectId,
          envId: environmentId,
          secretId: secret.id,
        }
      );

      // Copy in KEY=value format
      const formattedSecret = `${secret.key}=${plaintext}`;
      navigator.clipboard.writeText(formattedSecret);
      toast.success(`${secret.key}=... copied to clipboard`);
    } catch (error) {
      toast.error("Failed to copy secret");
      console.error(error);
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-lg border p-8 text-center">
        <p className="text-muted-foreground">Loading secrets...</p>
      </div>
    );
  }

  if (secrets.length === 0) {
    return (
      <div className="rounded-lg border p-8 text-center">
        <p className="text-muted-foreground">
          No secrets in {environmentName} environment yet.
        </p>
        <p className="text-sm text-muted-foreground mt-2">
          Add your first secret to get started.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search secrets..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <Badge variant="secondary">
          {filteredSecrets.length} {filteredSecrets.length === 1 ? "secret" : "secrets"}
        </Badge>
      </div>

      {/* Table */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Key</TableHead>
              <TableHead>Value</TableHead>
              <TableHead>Updated</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredSecrets.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground">
                  No secrets match your search.
                </TableCell>
              </TableRow>
            ) : (
              filteredSecrets.map((secret) => (
                <TableRow key={secret.id}>
                  <TableCell className="font-mono font-medium">
                    {secret.key}
                  </TableCell>
                  <TableCell className="font-mono">
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        {revealedSecrets.has(secret.id) ? (
                          <span className="select-all">
                            {revealedSecrets.get(secret.id)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            ••••••••••••••••
                          </span>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleReveal(secret.id)}
                        disabled={revealMutation.isPending}
                      >
                        {revealedSecrets.has(secret.id) ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCopy(secret.id)}
                        disabled={copyMutation.isPending}
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {formatDistanceToNow(new Date(secret.updatedAt))} ago
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCopyKeyValue(secret)}
                        disabled={copyMutation.isPending}
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            <MoreVertical className="h-4 w-4" />
                            <span className="sr-only">Open menu</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => onEdit?.(secret)}>
                            <Pencil className="mr-2 h-4 w-4" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => onDelete?.(secret.id)}
                            className="text-destructive focus:text-destructive"
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
