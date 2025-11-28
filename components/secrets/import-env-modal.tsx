"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Upload, FileText, CheckCircle2, X } from "lucide-react";
import { createId } from "@paralleldrive/cuid2";
import { useDropzone, type FileRejection } from "react-dropzone";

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
import { Button } from "@/components/ui/button";
import { parseEnvFile } from "@/lib/secrets/env-parser";
import { useProjectVaultKey } from "@/hooks/use-project-vault-key";
import { encryptSecret } from "@/lib/secrets/crypto";
import { cn } from "@/lib/utils";

const formSchema = z.object({
  environmentId: z.string().cuid(),
});

type FormValues = z.infer<typeof formSchema>;

interface Environment {
  id: string;
  name: string;
  color: string;
}

interface ParsedSecret {
  key: string;
  value: string;
}

interface ImportEnvModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  organizationId: string;
  environments: Environment[];
  defaultEnvironmentId?: string;
}

export function ImportEnvModal({
  open,
  onOpenChange,
  projectId,
  organizationId,
  environments,
  defaultEnvironmentId,
}: ImportEnvModalProps) {
  const queryClient = useQueryClient();
  const { data: projectVaultKey } = useProjectVaultKey(projectId);
  const [isProcessing, setIsProcessing] = useState(false);
  const [parsedSecrets, setParsedSecrets] = useState<ParsedSecret[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      environmentId: defaultEnvironmentId || environments[0]?.id || "",
    },
  });

  const importSecretsMutation = useMutation({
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
        throw new Error(error.error || "Failed to import secrets");
      }

      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: ["secrets", projectId],
      });
      toast.success(
        `Successfully imported ${data.imported} secret${
          data.imported !== 1 ? "s" : ""
        }`,
      );
      handleClose();
    },
  });

  const handleFileParse = (content: string, file: File) => {
    try {
      const parsed = parseEnvFile(content);
      
      // Filter to only valid secrets
      const validSecrets = parsed.filter((s) => s.isValid);
      const invalidCount = parsed.length - validSecrets.length;

      if (validSecrets.length === 0) {
        toast.error("No valid secrets found in file");
        setParsedSecrets([]);
        setSelectedFile(null);
        return;
      }

      setParsedSecrets(validSecrets);
      setSelectedFile(file);
      
      const message = `Parsed ${validSecrets.length} secret${validSecrets.length !== 1 ? "s" : ""} from ${file.name}` +
        (invalidCount > 0 ? ` (${invalidCount} invalid skipped)` : "");
      toast.success(message);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to parse .env file",
      );
      setParsedSecrets([]);
      setSelectedFile(null);
    }
  };

  const onDrop = (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) {
      toast.error("No file selected");
      return;
    }

    // Defensive: Validate filename pattern for .env files
    const envFilePattern = /^\.env(\.[a-z0-9_-]+)?$/i;
    if (!envFilePattern.test(file.name) && !file.name.endsWith('.txt')) {
      toast.error("Invalid file. Please select a .env or .env.* file");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      handleFileParse(content, file);
    };
    reader.onerror = () => {
      toast.error("Failed to read file. Please try again.");
      setSelectedFile(null);
      setParsedSecrets([]);
    };
    reader.readAsText(file);
  };

  const onDropRejected = (fileRejections: FileRejection[]) => {
    const rejection = fileRejections[0];
    if (rejection) {
      const fileName = rejection.file?.name || "Selected file";
      toast.error(
        `${fileName} cannot be imported. Please select a .env file (e.g., .env, .env.local, .env.development)`
      );
    }
  };

  const {
    getRootProps,
    getInputProps,
    isDragActive,
    open: openFileDialog,
  } = useDropzone({
    onDrop,
    onDropRejected,
    // No accept prop - allows file picker to show ALL files
    // Validation happens at parse time via parseEnvFile()
    maxFiles: 1,
    maxSize: 100 * 1024, // 100KB limit for safety
    noClick: true,
    noKeyboard: true,
  });

  const clearFile = () => {
    setSelectedFile(null);
    setParsedSecrets([]);
  };

  const onSubmit = async (values: FormValues) => {
    if (parsedSecrets.length === 0) {
      toast.error("No secrets to import");
      return;
    }

    setIsProcessing(true);

    try {
      // Check if project vault key is available
      if (!projectVaultKey) {
        toast.error("Project vault key not available");
        return;
      }

      // Encrypt all secrets
      const encryptedSecrets = await Promise.all(
        parsedSecrets.map(async (secret) => {
          const secretId = createId();
          const { encryptedValue, encryptedValueIV } = await encryptSecret(
            secret.value,
            projectVaultKey,
            {
              orgId: organizationId,
              projectId,
              envId: values.environmentId,
              secretId,
            },
          );

          return {
            id: secretId,
            key: secret.key,
            encryptedValue,
            encryptedValueIV,
          };
        }),
      );

      // Import secrets
      await importSecretsMutation.mutateAsync({
        projectId,
        environmentId: values.environmentId,
        secrets: encryptedSecrets,
      });
    } catch (error) {
      console.error("Error importing secrets:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to encrypt and import secrets"
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClose = () => {
    form.reset();
    setParsedSecrets([]);
    setSelectedFile(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import .env file</DialogTitle>
          <DialogDescription>
            Upload your .env file to bulk import secrets. Secrets are encrypted
            client-side.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Drag & Drop Zone */}
            <div className="space-y-4">
              <FormLabel>Upload .env file</FormLabel>

              {!selectedFile ? (
                <div
                  {...getRootProps()}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 text-center transition-colors cursor-pointer",
                    isDragActive
                      ? "border-primary bg-primary/5"
                      : "border-muted-foreground/25 hover:border-muted-foreground/50",
                  )}
                >
                  <input {...getInputProps()} />
                  <Upload className="mb-4 h-10 w-10 text-muted-foreground" />
                  <div className="space-y-2">
                    <p className="text-sm font-medium">
                      {isDragActive
                        ? "Drop your .env file here"
                        : "Drag and drop your .env file here"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      or{" "}
                      <button
                        type="button"
                        onClick={openFileDialog}
                        className="text-primary underline-offset-4 hover:underline font-medium"
                      >
                        choose file
                      </button>
                    </p>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Select any file containing environment variables (max 100KB)
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-3 rounded-lg border p-4 bg-muted/50">
                  <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {(selectedFile.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clearFile}
                    disabled={isProcessing || importSecretsMutation.isPending}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>

            {/* Preview */}
            {parsedSecrets.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <FormLabel>
                    Preview ({parsedSecrets.length} secrets)
                  </FormLabel>
                </div>
                <div className="rounded-md border max-h-60 overflow-y-auto">
                  <div className="p-4 space-y-2">
                    {parsedSecrets.map((secret, index) => (
                      <div
                        key={index}
                        className="flex items-start gap-2 text-sm font-mono"
                      >
                        <CheckCircle2 className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                        <div className="flex-1 overflow-hidden">
                          <span className="font-semibold">{secret.key}</span>
                          <span className="text-muted-foreground mx-2">=</span>
                          <span className="text-muted-foreground truncate">
                            {secret.value.substring(0, 30)}
                            {secret.value.length > 30 ? "..." : ""}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Environment Selection */}
            <FormField
              control={form.control}
              name="environmentId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Target environment</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    value={field.value}
                    disabled={isProcessing || importSecretsMutation.isPending}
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
                    All secrets will be imported into this environment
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
                disabled={isProcessing || importSecretsMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  parsedSecrets.length === 0 ||
                  isProcessing ||
                  importSecretsMutation.isPending
                }
              >
                {isProcessing || importSecretsMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Importing...
                  </>
                ) : (
                  `Import ${parsedSecrets.length} secret${
                    parsedSecrets.length !== 1 ? "s" : ""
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
