"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Upload, FileText, CheckCircle2 } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { parseEnvFile } from "@/lib/secrets/env-parser";
import { unwrapProjectVaultKey } from "@/lib/projects/crypto";
import { encryptSecret } from "@/lib/secrets/crypto";

const formSchema = z.object({
  envContent: z.string().min(1, "Please paste your .env file content"),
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
  const [isProcessing, setIsProcessing] = useState(false);
  const [parsedSecrets, setParsedSecrets] = useState<ParsedSecret[]>([]);
  const [showPreview, setShowPreview] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      envContent: "",
      environmentId: defaultEnvironmentId || environments[0]?.id || "",
    },
  });

  const importSecretsMutation = useMutation({
    mutationFn: async (data: {
      secrets: Array<{
        id: string;
        key: string;
        encryptedValue: string;
        encryptedValueIV: string;
        projectId: string;
        environmentId: string;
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
        `Successfully imported ${data.imported} secret${data.imported !== 1 ? "s" : ""}`
      );
      form.reset();
      setParsedSecrets([]);
      setShowPreview(false);
      onOpenChange(false);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const handleParse = () => {
    const content = form.getValues("envContent");

    try {
      const parsed = parseEnvFile(content);
      setParsedSecrets(parsed);
      setShowPreview(true);
      toast.success(`Parsed ${parsed.length} secret${parsed.length !== 1 ? "s" : ""}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to parse .env file");
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      form.setValue("envContent", content);
    };
    reader.readAsText(file);
  };

  const onSubmit = async (values: FormValues) => {
    if (parsedSecrets.length === 0) {
      toast.error("No secrets to import");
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
            }
          );

          return {
            id: secretId,
            key: secret.key,
            encryptedValue,
            encryptedValueIV,
            projectId,
            environmentId: values.environmentId,
          };
        })
      );

      // Import secrets
      await importSecretsMutation.mutateAsync({ secrets: encryptedSecrets });
    } catch (error) {
      console.error("Error importing secrets:", error);
      toast.error("Failed to encrypt and import secrets");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClose = () => {
    form.reset();
    setParsedSecrets([]);
    setShowPreview(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[700px]">
        <DialogHeader>
          <DialogTitle>Import .env file</DialogTitle>
          <DialogDescription>
            Upload or paste your .env file content to bulk import secrets.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* File Upload */}
            <div className="space-y-2">
              <FormLabel>Upload .env file</FormLabel>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => document.getElementById("file-upload")?.click()}
                  disabled={isProcessing || importSecretsMutation.isPending}
                >
                  <Upload className="mr-2 h-4 w-4" />
                  Choose file
                </Button>
                <input
                  id="file-upload"
                  type="file"
                  accept=".env,.txt"
                  className="hidden"
                  onChange={handleFileUpload}
                />
              </div>
              <FormDescription>
                Select a .env file from your computer
              </FormDescription>
            </div>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">Or</span>
              </div>
            </div>

            {/* Paste Content */}
            <FormField
              control={form.control}
              name="envContent"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Paste .env content</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="API_KEY=your_api_key_here&#10;DATABASE_URL=postgres://..."
                      className="font-mono resize-none"
                      rows={8}
                      {...field}
                      disabled={isProcessing || importSecretsMutation.isPending}
                    />
                  </FormControl>
                  <FormDescription>
                    Paste the contents of your .env file
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Parse Button */}
            {!showPreview && (
              <Button
                type="button"
                variant="outline"
                onClick={handleParse}
                disabled={!form.watch("envContent") || isProcessing}
                className="w-full"
              >
                <FileText className="mr-2 h-4 w-4" />
                Parse and preview
              </Button>
            )}

            {/* Preview */}
            {showPreview && parsedSecrets.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <FormLabel>Preview ({parsedSecrets.length} secrets)</FormLabel>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setParsedSecrets([]);
                      setShowPreview(false);
                    }}
                  >
                    Clear
                  </Button>
                </div>
                <div className="rounded-md border max-h-48 overflow-y-auto">
                  <div className="p-4 space-y-2">
                    {parsedSecrets.map((secret, index) => (
                      <div
                        key={index}
                        className="flex items-start gap-2 text-sm font-mono"
                      >
                        <CheckCircle2 className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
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
                  `Import ${parsedSecrets.length} secret${parsedSecrets.length !== 1 ? "s" : ""}`
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
