"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { unwrapProjectVaultKey } from "@/lib/projects/crypto";
import { encryptSecret } from "@/lib/secrets/crypto";

const formSchema = z.object({
  key: z
    .string()
    .regex(
      /^[A-Z][A-Z0-9_]{0,49}$/,
      "Key must start with a letter, contain only uppercase letters, numbers, and underscores (max 50 characters)"
    ),
  value: z.string().min(1, "Value is required").max(10240, "Value is too large (max 10KB)"),
  environmentId: z.string().cuid(),
});

type FormValues = z.infer<typeof formSchema>;

interface Environment {
  id: string;
  name: string;
  color: string;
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
  const [isEncrypting, setIsEncrypting] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      key: "",
      value: "",
      environmentId: defaultEnvironmentId || environments[0]?.id || "",
    },
  });

  const createSecretMutation = useMutation({
    mutationFn: async (data: {
      id: string;
      key: string;
      encryptedValue: string;
      encryptedValueIV: string;
      projectId: string;
      environmentId: string;
    }) => {
      const res = await fetch("/api/secrets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to create secret");
      }

      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["secrets", projectId, variables.environmentId],
      });
      toast.success("Secret created successfully");
      form.reset();
      onOpenChange(false);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const onSubmit = async (values: FormValues) => {
    setIsEncrypting(true);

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

      // Generate client-side secret ID for AAD binding
      const secretId = createId();

      // Encrypt the secret value
      const { encryptedValue, encryptedValueIV } = await encryptSecret(
        values.value,
        projectVaultKey,
        {
          orgId: organizationId,
          projectId,
          envId: values.environmentId,
          secretId,
        }
      );

      // Create secret
      await createSecretMutation.mutateAsync({
        id: secretId,
        key: values.key,
        encryptedValue,
        encryptedValueIV,
        projectId,
        environmentId: values.environmentId,
      });
    } catch (error) {
      console.error("Error creating secret:", error);
      toast.error("Failed to encrypt and create secret");
    } finally {
      setIsEncrypting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Add secret</DialogTitle>
          <DialogDescription>
            Add a new secret to your project. Values are encrypted client-side
            before being sent to the server.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="key"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Secret key</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="API_KEY"
                      className="font-mono"
                      {...field}
                      onChange={(e) => {
                        // Auto-convert to uppercase
                        field.onChange(e.target.value.toUpperCase());
                      }}
                      disabled={createSecretMutation.isPending || isEncrypting}
                    />
                  </FormControl>
                  <FormDescription>
                    Uppercase letters, numbers, and underscores only (must start
                    with a letter)
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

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
                      disabled={createSecretMutation.isPending || isEncrypting}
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
                    defaultValue={field.value}
                    disabled={createSecretMutation.isPending || isEncrypting}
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
                disabled={createSecretMutation.isPending || isEncrypting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createSecretMutation.isPending || isEncrypting}
              >
                {createSecretMutation.isPending || isEncrypting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Add secret"
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
