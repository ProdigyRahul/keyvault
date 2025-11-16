"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Plus, X, Eye, EyeOff } from "lucide-react";
import { createId } from "@paralleldrive/cuid2";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { parseEnvFile } from "@/lib/secrets/env-parser";
import { unwrapProjectVaultKey } from "@/lib/projects/crypto";
import { encryptSecret } from "@/lib/secrets/crypto";

const formSchema = z.object({
  environmentId: z.string().cuid(),
});

type FormValues = z.infer<typeof formSchema>;

interface Environment {
  id: string;
  name: string;
  color: string;
}

interface SecretRow {
  id: string;
  key: string;
  value: string;
}

interface CreateSecretModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  organizationId: string;
  environments: Environment[];
  defaultEnvironmentId?: string;
}

export function CreateSecretModal({
  open,
  onOpenChange,
  projectId,
  organizationId,
  environments,
  defaultEnvironmentId,
}: CreateSecretModalProps) {
  const queryClient = useQueryClient();
  const [isProcessing, setIsProcessing] = useState(false);
  const [secretRows, setSecretRows] = useState<SecretRow[]>([
    { id: createId(), key: "", value: "" },
  ]);
  const [visibleValues, setVisibleValues] = useState<Set<string>>(new Set());

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      environmentId: defaultEnvironmentId || environments[0]?.id || "",
    },
  });

  const createSecretsMutation = useMutation({
    mutationFn: async (data: {
      projectId: string;
      environmentId: string;
      secrets: Array<{
        id: string;
        key: string;
        encryptedValue: string;
        encryptedValueIV: string;
      }>;
    }) => {
      const res = await fetch("/api/secrets/bulk-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to create secrets");
      }

      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: ["secrets", projectId],
      });
      toast.success(
        `Successfully created ${data.imported} secret${data.imported !== 1 ? "s" : ""}`
      );
      handleClose();
    },
  });

  const addEmptyRow = () => {
    setSecretRows([...secretRows, { id: createId(), key: "", value: "" }]);
  };

  const removeRow = (id: string) => {
    if (secretRows.length === 1) {
      // Keep at least one row, just clear it
      setSecretRows([{ id: createId(), key: "", value: "" }]);
      return;
    }
    setSecretRows(secretRows.filter((row) => row.id !== id));
  };

  const updateRow = (id: string, field: "key" | "value", value: string) => {
    setSecretRows(
      secretRows.map((row) =>
        row.id === id
          ? { ...row, [field]: value }
          : row
      )
    );
  };

  const toggleValueVisibility = (id: string) => {
    setVisibleValues((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const handlePaste = (
    event: React.ClipboardEvent<HTMLInputElement>,
    currentRowId: string,
    field: "key" | "value"
  ) => {
    const pastedText = event.clipboardData.getData("text");

    // Check if multi-line paste (contains \n)
    if (pastedText.includes("\n") || pastedText.includes("=")) {
      event.preventDefault(); // Prevent default paste behavior

      try {
        // Parse the pasted content
        const parsed = parseEnvFile(pastedText);

        if (parsed.length > 0) {
          // Filter to only valid secrets
          const validSecrets = parsed.filter((s) => s.isValid);
          const invalidCount = parsed.length - validSecrets.length;

          if (validSecrets.length === 0) {
            toast.error("No valid secrets found in pasted content");
            return;
          }

          // Find index of current row
          const currentIndex = secretRows.findIndex(
            (row) => row.id === currentRowId
          );

          // Create new rows from valid parsed content
          const newRows = validSecrets.map((secret) => ({
            id: createId(),
            key: secret.key,
            value: secret.value,
          }));

          // Replace current row and add new rows
          const updatedRows = [
            ...secretRows.slice(0, currentIndex),
            ...newRows,
            ...secretRows.slice(currentIndex + 1),
          ];

          setSecretRows(updatedRows);
          
          // Show success with count of invalid entries if any
          const message = `Parsed ${validSecrets.length} secret${validSecrets.length !== 1 ? "s" : ""}` +
            (invalidCount > 0 ? ` (${invalidCount} invalid skipped)` : "");
          toast.success(message);
        }
      } catch (error) {
        // If parsing fails, try to handle as single KEY=value
        if (pastedText.includes("=")) {
          const [key, ...valueParts] = pastedText.split("=");
          const value = valueParts.join("="); // In case value contains =

          updateRow(currentRowId, "key", key.trim());
          updateRow(currentRowId, "value", value.trim());
        } else {
          // Just paste as normal if it's not env format
          toast.error("Invalid format. Use KEY=value format");
        }
      }
    }
    // For single-line paste without =, allow default behavior
  };

  const onSubmit = async (values: FormValues) => {
    // Filter out empty rows
    const validSecrets = secretRows.filter((row) => row.key && row.value);

    if (validSecrets.length === 0) {
      toast.error("Please add at least one secret");
      return;
    }

    setIsProcessing(true);

    try {
      // Get org vault key from sessionStorage
      const orgVaultKey = sessionStorage.getItem(
        `keyvault-org-vault-key-${organizationId}`
      );

      if (!orgVaultKey) {
        toast.error("Organization vault not unlocked");
        return;
      }

      // Fetch project to get wrapped vault key
      const projectRes = await fetch(`/api/projects/${projectId}`);
      if (!projectRes.ok) {
        throw new Error("Failed to fetch project");
      }
      const project = await projectRes.json();

      // Unwrap project vault key
      const projectVaultKey = await unwrapProjectVaultKey(
        project.wrappedProjectVaultKey,
        project.wrappedProjectVaultKeyIV,
        orgVaultKey,
        organizationId,
        projectId
      );

      // Encrypt all secrets
      const encryptedSecrets = await Promise.all(
        validSecrets.map(async (secret) => {
          const secretId = createId();
          const { encryptedValue, encryptedValueIV } = await encryptSecret(
            secret.value,
            projectVaultKey,
            {
              orgId: organizationId,
              projectId,
              envId: values.environmentId,
              secretId,
            }
          );

          return {
            id: secretId,
            key: secret.key,
            encryptedValue,
            encryptedValueIV,
          };
        })
      );

      // Create secrets
      await createSecretsMutation.mutateAsync({
        projectId,
        environmentId: values.environmentId,
        secrets: encryptedSecrets,
      });
    } catch (error) {
      console.error("Error creating secrets:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to encrypt and create secrets"
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClose = () => {
    form.reset();
    setSecretRows([{ id: createId(), key: "", value: "" }]);
    setVisibleValues(new Set());
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add secrets</DialogTitle>
          <DialogDescription>
            Add secrets to your project. Enter KEY=value pairs or paste from your .env file. Values are encrypted client-side.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Secrets Table */}
            <div className="space-y-2">
              <FormLabel>Secrets</FormLabel>

              {/* Table Header */}
              <div className="grid grid-cols-[1fr_1fr_80px] gap-2 px-3 py-2 text-sm font-medium text-muted-foreground border-b">
                <div>Key</div>
                <div>Value</div>
                <div></div>
              </div>

              {/* Table Rows */}
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {secretRows.map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-[1fr_1fr_80px] gap-2 items-center"
                  >
                    <Input
                      placeholder="API_KEY"
                      value={row.key}
                      onChange={(e) => updateRow(row.id, "key", e.target.value)}
                      onPaste={(e) => handlePaste(e, row.id, "key")}
                      className="font-mono"
                      disabled={isProcessing || createSecretsMutation.isPending}
                    />
                    <Input
                      placeholder="your_secret_value"
                      value={row.value}
                      onChange={(e) => updateRow(row.id, "value", e.target.value)}
                      onPaste={(e) => handlePaste(e, row.id, "value")}
                      className="font-mono"
                      type={visibleValues.has(row.id) ? "text" : "password"}
                      disabled={isProcessing || createSecretsMutation.isPending}
                    />
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => toggleValueVisibility(row.id)}
                        disabled={isProcessing || createSecretsMutation.isPending}
                        className="h-9 w-9"
                      >
                        {visibleValues.has(row.id) ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeRow(row.id)}
                        disabled={isProcessing || createSecretsMutation.isPending}
                        className="h-9 w-9"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add More Button */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addEmptyRow}
                disabled={isProcessing || createSecretsMutation.isPending}
                className="w-full"
              >
                <Plus className="mr-2 h-4 w-4" />
                Add More
              </Button>

              <p className="text-xs text-muted-foreground mt-2">
                Tip: Paste multiple KEY=value lines to auto-populate rows
              </p>
            </div>

            {/* Environment Selection */}
            <FormField
              control={form.control}
              name="environmentId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Environment</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    value={field.value}
                    disabled={isProcessing || createSecretsMutation.isPending}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select an environment" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {environments.map((env) => (
                        <SelectItem key={env.id} value={env.id}>
                          <div className="flex items-center gap-2">
                            <div
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: env.color }}
                            />
                            {env.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    All secrets will be added to this environment
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                disabled={isProcessing || createSecretsMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  secretRows.filter((r) => r.key && r.value).length === 0 ||
                  isProcessing ||
                  createSecretsMutation.isPending
                }
              >
                {isProcessing || createSecretsMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  `Add ${secretRows.filter((r) => r.key && r.value).length} secret${
                    secretRows.filter((r) => r.key && r.value).length !== 1 ? "s" : ""
                  }`
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
