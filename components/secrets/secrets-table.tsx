"use client";

import React, { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { Kbd, KbdGroup } from "@/components/ui/kbd";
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
  onDelete?: (secret: Secret) => void;
}

export function SecretsTable({
  projectId,
  organizationId,
  environmentId,
  environmentName,
  onEdit,
  onDelete,
}: SecretsTableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [revealedSecrets, setRevealedSecrets] = useState<Map<string, string>>(
    new Map()
  );
  const [decryptedCache, setDecryptedCache] = useState<Map<string, string>>(
    new Map()
  );
  const [unwrappedProjectKey, setUnwrappedProjectKey] = useState<string | null>(
    null
  );

  const searchInputRef = useRef<HTMLInputElement>(null);

  const isMac =
    typeof navigator !== "undefined" &&
    navigator.platform?.toLowerCase().includes("mac");

  // Keyboard shortcut: Cmd+K to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd+K (Mac) / Ctrl+K (Win/Linux): Focus search
      if ((e.metaKey || e.ctrlKey) && e.key === 'k' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        
        // Focus and select all text
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Escape: Clear search and blur
    if (e.key === "Escape") {
      setSearchQuery("");
      e.currentTarget.blur();
    }
  };

  // Helper function for clipboard operations with error handling
  const writeToClipboard = async (text: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(successMessage);
    } catch (error) {
      console.error("Clipboard write failed:", error);
      toast.error("Failed to copy to clipboard");
    }
  };

  // Fetch secrets for this environment (includes encrypted values and wrapped project key)
  const { data: secretsData, isLoading, isError, error } = useQuery<{
    secrets: Secret[];
    project: {
      id: string;
      wrappedProjectVaultKey: string;
      wrappedProjectVaultKeyIV: string;
    };
  }>({
    queryKey: ["secrets", projectId, environmentId],
    queryFn: async () => {
      const res = await fetch(
        `/api/secrets?projectId=${projectId}&environmentId=${environmentId}`
      );
      if (!res.ok) throw new Error("Failed to fetch secrets");
      return res.json();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes - secrets don't change frequently
  });

  const secrets = secretsData?.secrets || [];
  const projectData = secretsData?.project;

  // Filter secrets by search query
  const filteredSecrets = secrets.filter((secret) =>
    secret.key.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Unwrap project vault key once when project data loads
  React.useEffect(() => {
    const unwrapKey = async () => {
      if (!projectData || unwrappedProjectKey) return;

      try {
        const orgVaultKey = sessionStorage.getItem(
          `keyvault-org-vault-key-${organizationId}`
        );
        if (!orgVaultKey) {
          console.warn("Organization vault not unlocked");
          return;
        }

        const projectVaultKey = await unwrapProjectVaultKey(
          projectData.wrappedProjectVaultKey,
          projectData.wrappedProjectVaultKeyIV,
          orgVaultKey,
          organizationId,
          projectId
        );

        setUnwrappedProjectKey(projectVaultKey);
      } catch (error) {
        console.error("Failed to unwrap project vault key:", error);
        toast.error("Failed to unlock project vault");
      }
    };

    unwrapKey();
  }, [projectData, unwrappedProjectKey, organizationId, projectId]);

  // Decrypt secret using cached data (no API calls!)
  const decryptSecretFromCache = async (secret: Secret): Promise<string | null> => {
    if (!unwrappedProjectKey) {
      toast.error("Project vault not unlocked");
      return null;
    }

    try {
      const plaintext = await decryptSecret(
        secret.encryptedValue,
        secret.encryptedValueIV,
        unwrappedProjectKey,
        {
          orgId: organizationId,
          projectId,
          envId: environmentId,
          secretId: secret.id,
        }
      );
      return plaintext;
    } catch (error) {
      console.error("Decryption failed:", error);
      toast.error("Failed to decrypt secret");
      return null;
    }
  };

  const handleReveal = async (secret: Secret) => {
    if (revealedSecrets.has(secret.id)) {
      // Hide the secret
      setRevealedSecrets((prev) => {
        const newMap = new Map(prev);
        newMap.delete(secret.id);
        return newMap;
      });
    } else {
      // Check if already decrypted in cache
      const cachedPlaintext = decryptedCache.get(secret.id);

      if (cachedPlaintext) {
        // Use cached value
        setRevealedSecrets((prev) => new Map(prev).set(secret.id, cachedPlaintext));
      } else {
        // Decrypt from encrypted data (instant - no API call!)
        const plaintext = await decryptSecretFromCache(secret);
        if (!plaintext) return;

        // Cache the decrypted value for future use
        setDecryptedCache((prev) => new Map(prev).set(secret.id, plaintext));

        // Reveal the secret visually
        setRevealedSecrets((prev) => new Map(prev).set(secret.id, plaintext));
      }
    }
  };

  const handleCopy = async (secret: Secret) => {
    // Check if already decrypted in cache
    const cachedPlaintext = decryptedCache.get(secret.id) || revealedSecrets.get(secret.id);

    if (cachedPlaintext) {
      await writeToClipboard(cachedPlaintext, `${secret.key} copied to clipboard`);
      return;
    }

    // Decrypt from encrypted data (instant - no API call!)
    const plaintext = await decryptSecretFromCache(secret);
    if (!plaintext) return;

    // Cache the decrypted value for future use (but DON'T reveal it)
    setDecryptedCache((prev) => new Map(prev).set(secret.id, plaintext));

    await writeToClipboard(plaintext, `${secret.key} copied to clipboard`);
  };

  const handleCopyKeyValue = async (secret: Secret) => {
    // Check if already decrypted in cache
    const cachedPlaintext = decryptedCache.get(secret.id) || revealedSecrets.get(secret.id);

    if (cachedPlaintext) {
      const formattedSecret = `${secret.key}=${cachedPlaintext}`;
      await writeToClipboard(formattedSecret, `${secret.key}=... copied to clipboard`);
      return;
    }

    // Decrypt from encrypted data (instant - no API call!)
    const plaintext = await decryptSecretFromCache(secret);
    if (!plaintext) return;

    // Cache the decrypted value for future use (but DON'T reveal it)
    setDecryptedCache((prev) => new Map(prev).set(secret.id, plaintext));

    // Copy in KEY=value format
    const formattedSecret = `${secret.key}=${plaintext}`;
    await writeToClipboard(formattedSecret, `${secret.key}=... copied to clipboard`);
  };

  if (isLoading) {
    return (
      <div className="rounded-lg border p-8 text-center">
        <p className="text-muted-foreground">Loading secrets...</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-lg border p-8 text-center">
        <p className="text-destructive font-medium">Failed to load secrets</p>
        <p className="text-sm text-muted-foreground mt-2">
          {error instanceof Error ? error.message : "Please try again"}
        </p>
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
            ref={searchInputRef}
            placeholder="Search secrets..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            className="pl-9 pr-16"
          />
          <KbdGroup className="absolute right-3 top-1/2 -translate-y-1/2">
            <Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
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
                        onClick={() => handleReveal(secret)}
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
                        onClick={() => handleCopy(secret)}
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
                            onClick={() => onDelete?.(secret)}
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
