"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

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
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { unwrapProjectVaultKey } from "@/lib/projects/crypto";
import { encryptSecret, decryptSecret } from "@/lib/secrets/crypto";

const formSchema = z.object({
  value: z.string().min(1, "Value is required").max(10240, "Value is too large (max 10KB)"),
  environmentId: z.string().cuid(),
});

type FormValues = z.infer<typeof formSchema>;

interface Environment {
  id: string;
  name: string;
  color: string;
}

interface Secret {
  id: string;
  key: string;
  encryptedValue: string;
  encryptedValueIV: string;
  projectId: string;
  environmentId: string;
}

interface EditSecretModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  secret: Secret | null;
  projectId: string;
  organizationId: string;
  environments: Environment[];
}

export function EditSecretModal({
  open,
  onOpenChange,
  secret,
  projectId,
  organizationId,
  environments,
}: EditSecretModalProps) {
  const queryClient = useQueryClient();
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDecrypting, setIsDecrypting] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      value: "",
      environmentId: secret?.environmentId || "",
    },
  });

  // Decrypt and populate form when secret changes
  useEffect(() => {
    const decryptAndPopulate = async () => {
      if (!secret || !open) return;

      setIsDecrypting(true);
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

        // Decrypt the secret value
        const plaintext = await decryptSecret(
          secret.encryptedValue,
          secret.encryptedValueIV,
          projectVaultKey,
          {
            orgId: organizationId,
            projectId,
            envId: secret.environmentId,
            secretId: secret.id,
          }
        );

        // Populate form
        form.reset({
          value: plaintext,
          environmentId: secret.environmentId,
        });
      } catch (error) {
        console.error("Error decrypting secret:", error);
        toast.error("Failed to decrypt secret");
        onOpenChange(false);
      } finally {
        setIsDecrypting(false);
      }
    };

    decryptAndPopulate();
  }, [secret, open, organizationId, projectId, form, onOpenChange]);

  const updateSecretMutation = useMutation({
    mutationFn: async (data: {
      id: string;
      encryptedValue: string;
      encryptedValueIV: string;
      environmentId: string;
    }) => {
      const res = await fetch(`/api/secrets/${data.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          encryptedValue: data.encryptedValue,
          encryptedValueIV: data.encryptedValueIV,
          environmentId: data.environmentId,
        }),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to update secret");
      }

      return res.json();
    },
    onSuccess: (_, variables) => {
      // Invalidate queries for both old and new environments
      queryClient.invalidateQueries({
        queryKey: ["secrets", projectId],
      });
      toast.success("Secret updated successfully");
      form.reset();
      onOpenChange(false);
    },
  });

  const onSubmit = async (values: FormValues) => {
    if (!secret) return;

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

      // Encrypt the secret value with new environment ID
      const { encryptedValue, encryptedValueIV } = await encryptSecret(
        values.value,
        projectVaultKey,
        {
          orgId: organizationId,
          projectId,
          envId: values.environmentId,
          secretId: secret.id,
        }
      );

      // Update secret
      await updateSecretMutation.mutateAsync({
        id: secret.id,
        encryptedValue,
        encryptedValueIV,
        environmentId: values.environmentId,
      });
    } catch (error) {
      console.error("Error updating secret:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to encrypt and update secret"
      );
    } finally {
      setIsProcessing(false);
    }
  };

  if (!secret) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Edit secret</DialogTitle>
          <DialogDescription>
            Update the secret value or move it to a different environment.
          </DialogDescription>
        </DialogHeader>

        {isDecrypting ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              {/* Secret Key (Read-only) */}
              <div className="space-y-2">
                <FormLabel>Secret key</FormLabel>
                <Input
                  value={secret.key}
                  disabled
                  className="font-mono bg-muted"
                />
                <FormDescription>
                  Secret keys cannot be changed after creation
                </FormDescription>
              </div>

              <FormField
                control={form.control}
                name="value"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Secret value</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Your secret value"
                        className="font-mono resize-none"
                        rows={5}
                        {...field}
                        disabled={updateSecretMutation.isPending || isProcessing}
                      />
                    </FormControl>
                    <FormDescription>
                      The secret value (encrypted client-side, max 10KB)
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="environmentId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Environment</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                      disabled={updateSecretMutation.isPending || isProcessing}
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
                      Which environment this secret belongs to
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={updateSecretMutation.isPending || isProcessing}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={updateSecretMutation.isPending || isProcessing}
                >
                  {updateSecretMutation.isPending || isProcessing ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Updating...
                    </>
                  ) : (
                    "Update secret"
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
