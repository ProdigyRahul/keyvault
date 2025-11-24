"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Plus, X, Crown } from "lucide-react";
import { useSession } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { getVaultSalt } from "@/lib/vault/session";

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
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { ColorPicker } from "@/components/ui/color-picker";
import { generateProjectVaultKey } from "@/lib/projects/crypto";
import { createId } from "@paralleldrive/cuid2";

const formSchema = z.object({
  name: z.string().min(3, "Name must be at least 3 characters").max(50),
  description: z.string().max(200).optional(),
  environments: z
    .array(
      z.object({
        name: z.string(),
        color: z.string(),
      })
    )
    .min(1, "Select at least one environment"),
});

type FormValues = z.infer<typeof formSchema>;

interface CreateProjectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
}

const DEFAULT_ENVIRONMENTS = [
  { name: "Development", color: "#3b82f6" }, // blue-500
  { name: "Staging", color: "#eab308" }, // yellow-500
  { name: "Production", color: "#ef4444" }, // red-500
];

const CUSTOM_ENV_COLORS = [
  "#3b82f6", // blue
  "#eab308", // yellow
  "#ef4444", // red
  "#22c55e", // green
  "#a855f7", // purple
  "#ec4899", // pink
  "#14b8a6", // teal
  "#f97316", // orange
];

export function CreateProjectModal({
  open,
  onOpenChange,
  organizationId,
}: CreateProjectModalProps) {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const router = useRouter();
  const [isGeneratingKeys, setIsGeneratingKeys] = useState(false);
  const [selectedEnvs, setSelectedEnvs] = useState<Set<string>>(new Set());
  const [customEnvironments, setCustomEnvironments] = useState<
    { name: string; color: string }[]
  >([]);
  const [newEnvName, setNewEnvName] = useState("");
  const [newEnvColor, setNewEnvColor] = useState(CUSTOM_ENV_COLORS[0]);
  const [upgradeRequired, setUpgradeRequired] = useState(false);
  const [limitError, setLimitError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      description: "",
      environments: [],
    },
  });

  // Pre-select default environments when modal opens
  useEffect(() => {
    if (open) {
      // Pre-select all default environments
      setSelectedEnvs(new Set(DEFAULT_ENVIRONMENTS.map((e) => e.name)));
      // Sync to form for validation
      form.setValue("environments", DEFAULT_ENVIRONMENTS, { shouldValidate: true });
    } else {
      // Reset when modal closes
      setSelectedEnvs(new Set());
      setCustomEnvironments([]);
      form.reset();
    }
  }, [open, form]);

  const createProjectMutation = useMutation({
    mutationFn: async (
      data: FormValues & {
        id: string;
        organizationId: string;
        wrappedProjectVaultKey: string;
        wrappedProjectVaultKeyIV: string;
        kdfSalt: string | null;
      }
    ) => {
      const res = await fetch("/api/projects", {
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
        throw new Error(errorData.error || "Failed to create project");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects", organizationId] });
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("Project created successfully");
      form.reset();
      setSelectedEnvs(new Set());
      setCustomEnvironments([]);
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

  const toggleEnvironment = (envName: string) => {
    const newSelected = new Set(selectedEnvs);
    if (newSelected.has(envName)) {
      newSelected.delete(envName);
    } else {
      newSelected.add(envName);
    }
    setSelectedEnvs(newSelected);

    // Sync to form: Build environments array from selections
    const environments = [
      ...DEFAULT_ENVIRONMENTS.filter((env) => newSelected.has(env.name)),
      ...customEnvironments.filter((env) => newSelected.has(env.name)),
    ];
    form.setValue("environments", environments, { shouldValidate: true });
  };

  const addCustomEnvironment = () => {
    if (!newEnvName.trim()) {
      toast.error("Environment name is required");
      return;
    }

    if (newEnvName.length > 20) {
      toast.error("Environment name must be 20 characters or less");
      return;
    }

    // Check if name already exists
    const allEnvNames = [
      ...DEFAULT_ENVIRONMENTS.map((e) => e.name.toLowerCase()),
      ...customEnvironments.map((e) => e.name.toLowerCase()),
    ];

    if (allEnvNames.includes(newEnvName.toLowerCase())) {
      toast.error("Environment name already exists");
      return;
    }

    const newEnv = { name: newEnvName, color: newEnvColor };
    const newCustomEnvs = [...customEnvironments, newEnv];
    const newSelected = new Set([...selectedEnvs, newEnvName]);

    setCustomEnvironments(newCustomEnvs);
    setSelectedEnvs(newSelected);

    // Sync to form
    const environments = [
      ...DEFAULT_ENVIRONMENTS.filter((env) => newSelected.has(env.name)),
      ...newCustomEnvs,
    ];
    form.setValue("environments", environments, { shouldValidate: true });

    setNewEnvName("");
    setNewEnvColor(CUSTOM_ENV_COLORS[0]);
  };

  const removeCustomEnvironment = (envName: string) => {
    const newCustomEnvs = customEnvironments.filter((e) => e.name !== envName);
    const newSelected = new Set(selectedEnvs);
    newSelected.delete(envName);

    setCustomEnvironments(newCustomEnvs);
    setSelectedEnvs(newSelected);

    // Sync to form
    const environments = [
      ...DEFAULT_ENVIRONMENTS.filter((env) => newSelected.has(env.name)),
      ...newCustomEnvs.filter((env) => newSelected.has(env.name)),
    ];
    form.setValue("environments", environments, { shouldValidate: true });
  };

  const onSubmit = async (values: FormValues) => {
    // Form validation already ensures environments.length >= 1
    setIsGeneratingKeys(true);

    // Track whether we reached the mutation (to avoid double-toasting)
    let mutationAttempted = false;

    try {
      // CRITICAL: Use personal vault key (not org vault) for 2-layer architecture
      const personalVaultKey = sessionStorage.getItem("keyvault-vault-key");

      if (!personalVaultKey) {
        toast.error("Vault not unlocked. Please unlock your vault first.");
        return;
      }

      if (!session?.user?.id) {
        toast.error("User session not found. Please sign in again.");
        return;
      }

      // Generate client-side project ID for AAD binding
      const projectId = createId();

      // Wrap project key with PERSONAL vault key (matches decrypt path)
      const { wrappedProjectVaultKey, wrappedProjectVaultKeyIV } =
        await generateProjectVaultKey(personalVaultKey, session.user.id, projectId);

      // Create project - values.environments already has correct data from form
      mutationAttempted = true;
      await createProjectMutation.mutateAsync({
        ...values,
        id: projectId,
        organizationId,
        wrappedProjectVaultKey,
        wrappedProjectVaultKeyIV,
        kdfSalt: getVaultSalt(), // Add for server validation
      });
    } catch (error) {
      console.error("Error creating project:", error);
      // Only toast for pre-mutation errors (crypto failures)
      // Mutation errors are handled by the onError callback
      if (!mutationAttempted) {
        toast.error("Failed to generate encryption keys");
      }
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
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create project</DialogTitle>
          <DialogDescription>
            Create a new project to organize your secrets by application or
            service.
          </DialogDescription>
        </DialogHeader>

        {upgradeRequired ? (
          <div className="flex flex-col items-center gap-4 py-6">
            <div className="flex size-16 items-center justify-center rounded-full bg-amber-500/10">
              <Crown className="size-8 text-amber-500" />
            </div>
            <div className="text-center">
              <h3 className="font-semibold text-lg">Project Limit Reached</h3>
              <p className="text-muted-foreground text-sm mt-1">
                {limitError || "You've reached the maximum number of projects for your plan."}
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
                  <FormLabel>Project name</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="My Project"
                      {...field}
                      disabled={createProjectMutation.isPending || isGeneratingKeys}
                    />
                  </FormControl>
                  <FormDescription>
                    A descriptive name for your project
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description (optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Production API for web application"
                      className="resize-none"
                      rows={3}
                      {...field}
                      disabled={createProjectMutation.isPending || isGeneratingKeys}
                    />
                  </FormControl>
                  <FormDescription>
                    Brief description of this project (max 200 characters)
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-3">
              <div>
                <label className="text-sm font-medium">Environments</label>
                <p className="text-sm text-muted-foreground">
                  Select environments for this project
                </p>
              </div>

              {/* Default Environments */}
              <div className="space-y-2">
                {DEFAULT_ENVIRONMENTS.map((env) => (
                  <div
                    key={env.name}
                    className="flex items-center space-x-3 rounded-md border p-3 hover:bg-muted/50 transition-colors"
                  >
                    <Checkbox
                      id={env.name}
                      checked={selectedEnvs.has(env.name)}
                      onCheckedChange={() => toggleEnvironment(env.name)}
                    />
                    <label
                      htmlFor={env.name}
                      className="flex-1 flex items-center gap-2 text-sm font-medium cursor-pointer"
                    >
                      <Badge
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
                    </label>
                  </div>
                ))}
              </div>

              {/* Custom Environments */}
              {customEnvironments.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-sm font-medium">Custom environments</p>
                  {customEnvironments.map((env) => (
                    <div
                      key={env.name}
                      className="flex items-center space-x-3 rounded-md border p-3 hover:bg-muted/50 transition-colors"
                    >
                      <Checkbox
                        id={env.name}
                        checked={selectedEnvs.has(env.name)}
                        onCheckedChange={() => toggleEnvironment(env.name)}
                      />
                      <label
                        htmlFor={env.name}
                        className="flex-1 flex items-center gap-2 text-sm font-medium cursor-pointer"
                      >
                        <Badge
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
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeCustomEnvironment(env.name)}
                        className="h-8 w-8 p-0"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {/* Add Custom Environment */}
              <div className="rounded-lg border border-dashed p-4 space-y-3">
                <p className="text-sm font-medium">Add custom environment</p>
                <div className="flex gap-2">
                  <Input
                    placeholder="Environment name"
                    value={newEnvName}
                    onChange={(e) => setNewEnvName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomEnvironment();
                      }
                    }}
                    className="flex-1"
                  />
                  <ColorPicker
                    value={newEnvColor}
                    onChange={setNewEnvColor}
                    presetColors={CUSTOM_ENV_COLORS}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={addCustomEnvironment}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={createProjectMutation.isPending || isGeneratingKeys}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  createProjectMutation.isPending ||
                  isGeneratingKeys ||
                  selectedEnvs.size === 0
                }
              >
                {createProjectMutation.isPending || isGeneratingKeys ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Create project"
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
