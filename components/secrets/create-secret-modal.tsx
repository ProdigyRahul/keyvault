"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Loader2,
  Plus,
  X,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle,
  AlertTriangle,
  Crown,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { createId } from "@paralleldrive/cuid2";
import { SecretGeneratorPopover } from "./secret-generator-popover";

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
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { parseEnvFile } from "@/lib/secrets/env-parser";
import { useProjectVaultKey } from "@/hooks/use-project-vault-key";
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
  const router = useRouter();
  const { data: projectVaultKey, isLoading: isLoadingVaultKey } =
    useProjectVaultKey(projectId);

  const [isProcessing, setIsProcessing] = useState(false);
  const [secretRows, setSecretRows] = useState<SecretRow[]>([
    { id: createId(), key: "", value: "" },
  ]);
  const [visibleValues, setVisibleValues] = useState<Set<string>>(new Set());
  const [existingKeys, setExistingKeys] = useState<Set<string>>(new Set());
  const [isLoadingKeys, setIsLoadingKeys] = useState(false);
  const [lastAddedRowId, setLastAddedRowId] = useState<string | null>(null);
  const [upgradeRequired, setUpgradeRequired] = useState(false);
  const [limitError, setLimitError] = useState<string | null>(null);
  
  const keyInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const valueInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  const isMac =
    typeof navigator !== "undefined" &&
    navigator.platform?.toLowerCase().includes("mac");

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
        const errorData = await res.json();
        // Check if this is an upgrade required error
        if (errorData.upgradeRequired) {
          setUpgradeRequired(true);
          setLimitError(errorData.error || errorData.message);
          throw new Error("UPGRADE_REQUIRED");
        }
        throw new Error(errorData.error || "Failed to create secrets");
      }

      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: ["secrets", projectId],
      });
      toast.success(
        `Successfully created ${data.imported} secret${
          data.imported !== 1 ? "s" : ""
        }`
      );
      setUpgradeRequired(false);
      setLimitError(null);
      handleClose();
    },
    onError: (error: Error) => {
      // Don't show toast for upgrade required - we show inline UI instead
      if (error.message !== "UPGRADE_REQUIRED") {
        toast.error(error.message);
      }
    },
  });

  // State update functions (using functional updates to avoid stale closures)
  const addEmptyRow = useCallback(() => {
    const newRowId = createId();
    setSecretRows((prev) => [
      ...prev,
      { id: newRowId, key: "", value: "" }
    ]);
    setLastAddedRowId(newRowId);
  }, []);

  const removeRow = useCallback((id: string) => {
    setSecretRows((prev) => {
      if (prev.length === 1) {
        // Keep at least one row, just clear it
        return [{ id: createId(), key: "", value: "" }];
      }
      return prev.filter((row) => row.id !== id);
    });
  }, []);

  const updateRow = useCallback(
    (id: string, field: "key" | "value", value: string) => {
      setSecretRows((prev) =>
        prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
      );
    },
    []
  );

  const clearAllRows = useCallback(() => {
    setSecretRows([{ id: createId(), key: "", value: "" }]);
    setVisibleValues(new Set());
    setLastAddedRowId(null);
    toast.success("All secrets cleared");
  }, []);

  const handleClearAll = useCallback(() => {
    const hasData = secretRows.some((row) => row.key || row.value);

    if (hasData) {
      const confirmed = window.confirm(
        "Are you sure you want to clear all secrets? This cannot be undone."
      );
      if (confirmed) {
        clearAllRows();
      }
    } else {
      clearAllRows();
    }
  }, [secretRows, clearAllRows]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>, rowId: string) => {
      // Only handle Backspace
      if (e.key !== "Backspace") return;

      const input = e.currentTarget;
      const cursorPosition = input.selectionStart;

      // Only trigger if cursor is at position 0 (start of input)
      if (cursorPosition !== 0) return;

      // Get current row index
      const currentRowIndex = secretRows.findIndex((r) => r.id === rowId);

      // Must not be first row
      if (currentRowIndex <= 0) return;

      // Get current row
      const currentRow = secretRows[currentRowIndex];

      // Current row must be empty
      if (currentRow.key !== "" || currentRow.value !== "") return;

      // Get row above
      const rowAbove = secretRows[currentRowIndex - 1];

      // Row above must be empty
      if (rowAbove.key === "" && rowAbove.value === "") {
        // Prevent default backspace behavior
        e.preventDefault();

        // Delete the row above
        removeRow(rowAbove.id);
      }
    },
    [secretRows, removeRow]
  );

  const handleValueBackspace = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>, rowId: string) => {
      // Only handle Backspace
      if (e.key !== "Backspace") return;

      const input = e.currentTarget;
      const cursorPosition = input.selectionStart;

      // Only trigger if cursor is at position 0 (start of input)
      if (cursorPosition !== 0) return;

      // Get current row
      const currentRow = secretRows.find((r) => r.id === rowId);
      if (!currentRow) return;

      // Value must be empty
      if (currentRow.value !== "") return;

      // Prevent default backspace behavior
      e.preventDefault();

      // Focus the Key input of the same row
      const keyInput = keyInputRefs.current.get(rowId);
      if (keyInput) {
        keyInput.focus();
        // Move cursor to end of Key input (natural editing position)
        keyInput.setSelectionRange(keyInput.value.length, keyInput.value.length);
      }
    },
    [secretRows]
  );

  // Auto-focus newly added row
  useEffect(() => {
    if (lastAddedRowId) {
      const timer = setTimeout(() => {
        const input = keyInputRefs.current.get(lastAddedRowId);
        if (input) {
          input.focus();
          input.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        setLastAddedRowId(null);
      }, 0);
      
      return () => clearTimeout(timer);
    }
  }, [lastAddedRowId]);

  // Fetch existing keys for conflict detection
  useEffect(() => {
    // Initial fetch when modal opens
    if (open) {
      const envId = form.getValues("environmentId");
      if (envId) {
        setIsLoadingKeys(true);
        fetch(
          `/api/secrets?projectId=${projectId}&environmentId=${envId}&keysOnly=true`
        )
          .then((res) => (res.ok ? res.json() : Promise.reject()))
          .then((data) => setExistingKeys(new Set(data.keys)))
          .catch((error) =>
            console.error("Failed to fetch existing keys:", error)
          )
          .finally(() => setIsLoadingKeys(false));
      }
    } else {
      // Clear keys when modal closes
      setExistingKeys(new Set());
    }

    // Watch for environment changes while modal is open
    const subscription = form.watch((value, { name }) => {
      if (name === "environmentId" && open && value.environmentId) {
        setIsLoadingKeys(true);
        fetch(
          `/api/secrets?projectId=${projectId}&environmentId=${value.environmentId}&keysOnly=true`
        )
          .then((res) => (res.ok ? res.json() : Promise.reject()))
          .then((data) => setExistingKeys(new Set(data.keys)))
          .catch((error) =>
            console.error("Failed to fetch existing keys:", error)
          )
          .finally(() => setIsLoadingKeys(false));
      }
    });

    return () => subscription.unsubscribe();
  }, [open, form, projectId]);

  // Keyboard shortcut: Cmd+Enter (Add More)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd+Enter (Mac) / Ctrl+Enter (Win/Linux): Add More
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        addEmptyRow();
        return;
      }
    };

    if (open) {
      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }
  }, [open, addEmptyRow]);

  // Helper to check if key exists in environment
  const hasConflict = useCallback(
    (key: string): boolean => {
      if (!key.trim()) return false;
      return existingKeys.has(key.trim());
    },
    [existingKeys]
  );

  // Helper to check if key is duplicated within the form
  const hasDuplicateInForm = useCallback(
    (key: string, currentRowId: string): boolean => {
      if (!key.trim()) return false;
      const trimmedKey = key.trim();

      // Check if any OTHER row has the same key
      return secretRows.some(
        (row) => row.id !== currentRowId && row.key.trim() === trimmedKey
      );
    },
    [secretRows]
  );

  // Compute valid rows (what will actually be saved)
  const validRows = secretRows.filter((row) => row.key && row.value);

  // Count conflicts among valid rows only
  const conflictCount = validRows.filter((row) =>
    hasConflict(row.key)
  ).length;

  // Calculate new secrets count
  const newSecretsCount = validRows.length - conflictCount;

  // Count unique duplicate keys in form
  const formDuplicateKeys = new Set<string>();
  const keyOccurrences = new Map<string, number>();

  validRows.forEach((row) => {
    const trimmedKey = row.key.trim();
    keyOccurrences.set(trimmedKey, (keyOccurrences.get(trimmedKey) || 0) + 1);
  });

  keyOccurrences.forEach((count, key) => {
    if (count > 1) {
      formDuplicateKeys.add(key);
    }
  });

  const formDuplicatesCount = formDuplicateKeys.size;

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
          const message =
            `Parsed ${validSecrets.length} secret${
              validSecrets.length !== 1 ? "s" : ""
            }` + (invalidCount > 0 ? ` (${invalidCount} invalid skipped)` : "");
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

    // Track whether we reached the mutation (to avoid double-toasting)
    let mutationAttempted = false;

    try {
      // Check if project vault key is available
      if (!projectVaultKey) {
        toast.error("Project vault key not available");
        return;
      }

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
      mutationAttempted = true;
      await createSecretsMutation.mutateAsync({
        projectId,
        environmentId: values.environmentId,
        secrets: encryptedSecrets,
      });
    } catch (error) {
      console.error("Error creating secrets:", error);
      // Only toast for pre-mutation errors (encryption failures)
      // Mutation errors are handled by the onError callback
      if (!mutationAttempted) {
        toast.error("Failed to encrypt and create secrets");
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClose = () => {
    form.reset();
    setSecretRows([{ id: createId(), key: "", value: "" }]);
    setVisibleValues(new Set());
    setUpgradeRequired(false);
    setLimitError(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add secrets</DialogTitle>
          <DialogDescription>
            Add secrets to your project. Enter KEY=value pairs or paste from
            your .env file. Values are encrypted client-side.
          </DialogDescription>
        </DialogHeader>

        {upgradeRequired ? (
          <div className="flex flex-col items-center gap-4 py-6">
            <div className="flex size-16 items-center justify-center rounded-full bg-amber-500/10">
              <Crown className="size-8 text-amber-500" />
            </div>
            <div className="text-center">
              <h3 className="font-semibold text-lg">Secret Limit Reached</h3>
              <p className="text-muted-foreground text-sm mt-1">
                {limitError || "You've reached the maximum number of secrets for your plan."}
              </p>
            </div>
            <div className="flex gap-3 mt-2">
              <Button variant="outline" onClick={handleClose}>
                Cancel
              </Button>
              <Button onClick={() => {
                handleClose();
                router.push("/dashboard/billing");
              }}>
                <Crown className="size-4 mr-2" />
                Upgrade Plan
              </Button>
            </div>
          </div>
        ) : (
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
              <div className="space-y-2 max-h-[400px] overflow-y-auto px-1 py-1">
                {secretRows.map((row) => {
                  const conflict = hasConflict(row.key);
                  const duplicateInForm = hasDuplicateInForm(row.key, row.id);

                  return (
                    <div key={row.id} className="space-y-1">
                      <div className="grid grid-cols-[1fr_1fr_80px] gap-2 items-center">
                        <Input
                          ref={(el) => {
                            if (el) {
                              keyInputRefs.current.set(row.id, el);
                            } else {
                              keyInputRefs.current.delete(row.id);
                            }
                          }}
                          placeholder="API_KEY"
                          value={row.key}
                          onChange={(e) =>
                            updateRow(row.id, "key", e.target.value)
                          }
                          onPaste={(e) => handlePaste(e, row.id, "key")}
                          onKeyDown={(e) => handleKeyDown(e, row.id)}
                          className={cn(
                            "font-mono",
                            duplicateInForm && [
                              "border-red-500",
                              "focus:border-red-600",
                              "focus-visible:border-red-600",
                              "focus:ring-0",
                              "focus-visible:ring-0",
                              "focus:ring-offset-0",
                            ],
                            !duplicateInForm && conflict && [
                              "border-amber-500",
                              "focus:border-amber-600",
                              "focus-visible:border-amber-600",
                              "focus:ring-0",
                              "focus-visible:ring-0",
                              "focus:ring-offset-0",
                            ]
                          )}
                          disabled={
                            isProcessing || createSecretsMutation.isPending
                          }
                        />
                        <div className="relative">
                          <Input
                            ref={(el) => {
                              if (el) {
                                valueInputRefs.current.set(row.id, el);
                              } else {
                                valueInputRefs.current.delete(row.id);
                              }
                            }}
                            placeholder="your_secret_value"
                            value={row.value}
                            onChange={(e) =>
                              updateRow(row.id, "value", e.target.value)
                            }
                            onPaste={(e) => handlePaste(e, row.id, "value")}
                            onKeyDown={(e) => handleValueBackspace(e, row.id)}
                            className="font-mono pr-8"
                            type={visibleValues.has(row.id) ? "text" : "password"}
                            disabled={
                              isProcessing || createSecretsMutation.isPending
                            }
                          />
                          <div className="absolute right-1 top-1/2 -translate-y-1/2">
                            <SecretGeneratorPopover
                              onGenerate={(value) => {
                                updateRow(row.id, "value", value);
                              }}
                              disabled={
                                isProcessing || createSecretsMutation.isPending
                              }
                            />
                          </div>
                        </div>
                        <div className="flex gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => toggleValueVisibility(row.id)}
                            disabled={
                              isProcessing || createSecretsMutation.isPending
                            }
                            className="h-9 w-9"
                            aria-label={visibleValues.has(row.id) ? "Hide secret value" : "Show secret value"}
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
                            disabled={
                              isProcessing || createSecretsMutation.isPending
                            }
                            className="h-9 w-9"
                            aria-label="Remove secret row"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      {/* Duplicate Error - RED (highest priority) */}
                      {duplicateInForm && row.key && (
                        <div className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-500 pl-1">
                          <AlertCircle className="h-3 w-3" />
                          <span>Duplicate key</span>
                        </div>
                      )}

                      {/* Backend Conflict Warning - AMBER (only if no form duplicate) */}
                      {!duplicateInForm && conflict && row.key && (
                        <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-500 pl-1">
                          <AlertCircle className="h-3 w-3" />
                          <span>Already exists</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Add More and Clear All Buttons */}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addEmptyRow}
                  disabled={isProcessing || createSecretsMutation.isPending}
                  className="flex items-center gap-2"
                >
                  <Plus className="h-4 w-4" />
                  Add More
                  <KbdGroup className="ml-2">
                    <Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd>
                    <Kbd>⏎</Kbd>
                  </KbdGroup>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleClearAll}
                  disabled={
                    isProcessing ||
                    createSecretsMutation.isPending ||
                    (secretRows.length === 1 &&
                      !secretRows[0].key &&
                      !secretRows[0].value)
                  }
                  className="flex items-center gap-2"
                >
                  <X className="h-4 w-4" />
                  Clear All
                </Button>
              </div>

              <p className="text-xs text-muted-foreground mt-2">
                Tip: Paste multiple KEY=value lines to auto-populate rows
              </p>

              {/* Form Duplicates Summary - RED (highest priority) */}
              {formDuplicatesCount > 0 && (
                <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950 p-3 text-sm">
                  <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-500 shrink-0" />
                  <p className="text-red-900 dark:text-red-100">
                    <strong>{formDuplicatesCount}</strong> duplicate key
                    {formDuplicatesCount !== 1 ? "s" : ""} detected - please use unique keys
                  </p>
                </div>
              )}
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
                  validRows.length === 0 ||
                  isProcessing ||
                  createSecretsMutation.isPending ||
                  formDuplicatesCount > 0 ||
                  conflictCount > 0
                }
              >
                {isProcessing || createSecretsMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {isProcessing ? "Encrypting..." : "Saving..."}
                  </>
                ) : (
                  (() => {
                    if (conflictCount > 0 && newSecretsCount > 0) {
                      return `Save ${newSecretsCount} New Secret${
                        newSecretsCount !== 1 ? "s" : ""
                      }`;
                    } else if (conflictCount > 0 && newSecretsCount === 0) {
                      return "All Exist - Nothing to Save";
                    } else {
                      return `Add ${validRows.length} secret${
                        validRows.length !== 1 ? "s" : ""
                      }`;
                    }
                  })()
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
