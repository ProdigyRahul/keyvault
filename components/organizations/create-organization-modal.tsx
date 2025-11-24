"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Crown } from "lucide-react";
import { useRouter } from "next/navigation";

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
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { generateOrgVaultKey } from "@/lib/organizations/crypto";
import { useSession } from "@/lib/auth-client";

const formSchema = z.object({
  name: z.string().min(3, "Name must be at least 3 characters").max(50),
});

type FormValues = z.infer<typeof formSchema>;

interface CreateOrganizationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateOrganizationModal({
  open,
  onOpenChange,
}: CreateOrganizationModalProps) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [isGeneratingKeys, setIsGeneratingKeys] = useState(false);
  const [upgradeRequired, setUpgradeRequired] = useState(false);
  const [limitError, setLimitError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
    },
  });

  const createOrgMutation = useMutation({
    mutationFn: async (data: FormValues & {
      wrappedOrgVaultKey: string;
      wrappedOrgVaultKeyIV: string;
      kdfSalt: string;
    }) => {
      const res = await fetch("/api/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const errorData = await res.json();
        // Check if this is an upgrade required error
        if (errorData.upgradeRequired) {
          setUpgradeRequired(true);
          setLimitError(errorData.error);
          throw new Error("UPGRADE_REQUIRED");
        }
        throw new Error(errorData.error || "Failed to create organization");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("Organization created successfully");
      form.reset();
      setUpgradeRequired(false);
      setLimitError(null);
      onOpenChange(false);
    },
    onError: (error: Error) => {
      // Don't show toast for upgrade required - we show inline UI instead
      if (error.message !== "UPGRADE_REQUIRED") {
        toast.error(error.message);
      }
    },
  });

  const onSubmit = async (values: FormValues) => {
    if (!session?.user?.id) {
      toast.error("You must be logged in to create an organization");
      return;
    }

    setIsGeneratingKeys(true);

    try {
      // Get personal vault key from sessionStorage
      const personalVaultKey = sessionStorage.getItem("keyvault-vault-key");

      if (!personalVaultKey) {
        toast.error("Vault not unlocked. Please unlock your vault first.");
        return;
      }

      // Generate organization vault key
      const { orgVaultKey, wrappedOrgVaultKey, wrappedOrgVaultKeyIV } =
        await generateOrgVaultKey(personalVaultKey, session.user.id);

      // Generate KDF salt for this org
      const kdfSalt = btoa(
        String.fromCharCode(
          ...crypto.getRandomValues(new Uint8Array(16))
        )
      );

      // Create organization
      const result = await createOrgMutation.mutateAsync({
        ...values,
        wrappedOrgVaultKey,
        wrappedOrgVaultKeyIV,
        kdfSalt,
      });

      // Store org vault key in sessionStorage for immediate use
      if (result.organization?.id) {
        sessionStorage.setItem(
          `keyvault-org-vault-key-${result.organization.id}`,
          orgVaultKey
        );
      }
    } catch (error) {
      console.error("Error creating organization:", error);
      // Don't show toast here - mutation's onError already handles it
    } finally {
      setIsGeneratingKeys(false);
    }
  };

  // Reset upgrade state when modal closes
  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setUpgradeRequired(false);
      setLimitError(null);
    }
    onOpenChange(isOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Create organization</DialogTitle>
          <DialogDescription>
            Create a new organization to manage secrets for different teams or
            projects.
          </DialogDescription>
        </DialogHeader>

        {upgradeRequired ? (
          <div className="flex flex-col items-center gap-4 py-6">
            <div className="flex size-16 items-center justify-center rounded-full bg-amber-500/10">
              <Crown className="size-8 text-amber-500" />
            </div>
            <div className="text-center">
              <h3 className="font-semibold text-lg">Organization Limit Reached</h3>
              <p className="text-muted-foreground text-sm mt-1">
                {limitError || "You've reached the maximum number of organizations for your plan."}
              </p>
            </div>
            <div className="flex gap-3 mt-2">
              <Button variant="outline" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={() => {
                handleOpenChange(false);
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
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Organization name</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Acme Corp"
                      {...field}
                      disabled={createOrgMutation.isPending || isGeneratingKeys}
                    />
                  </FormControl>
                  <FormDescription>
                    A descriptive name for your organization
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={createOrgMutation.isPending || isGeneratingKeys}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createOrgMutation.isPending || isGeneratingKeys}
              >
                {createOrgMutation.isPending || isGeneratingKeys ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Create organization"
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
