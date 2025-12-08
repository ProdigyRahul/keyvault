"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Loader2, AlertTriangle, ShieldCheck } from "lucide-react";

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
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ScopeSelector } from "@/components/tokens/scope-selector";
import { useTokens } from "@/hooks/use-tokens";
import { Progress } from "@/components/ui/progress";
import { useRouter } from "next/navigation";

const formSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  permissions: z
    .array(z.enum(["READ", "WRITE", "ADMIN"]))
    .min(1, "Select at least one permission"),
  scopeType: z.enum(["ALL", "ORGANIZATION", "PROJECT", "ENVIRONMENT"]),
  scopeId: z.string().optional().nullable(),
  expiresAt: z.string().optional().nullable(),
});

type FormValues = z.infer<typeof formSchema>;

interface TokenUsage {
  currentCount: number;
  maxTokens: number;
  planName: string;
}

interface CreateTokenDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (data: { token: string; name: string }) => void;
  usage: TokenUsage | null;
}

const EXPIRATION_OPTIONS = [
  { value: "30d", label: "30 days" },
  { value: "60d", label: "60 days" },
  { value: "90d", label: "90 days" },
  { value: "180d", label: "180 days" },
  { value: "1y", label: "1 year" },
  { value: "never", label: "No expiration" },
];

const PERMISSION_DESCRIPTIONS = {
  READ: "View secrets and project data",
  WRITE: "Create and update secrets",
  ADMIN: "Full access including delete operations",
};

function calculateExpiryDate(option: string): string | null {
  if (option === "never") return null;

  const now = new Date();
  const days = parseInt(option);

  if (option.endsWith("y")) {
    now.setFullYear(now.getFullYear() + 1);
  } else {
    now.setDate(now.getDate() + days);
  }

  return now.toISOString();
}

export function CreateTokenDialog({
  open,
  onOpenChange,
  onSuccess,
  usage,
}: CreateTokenDialogProps) {
  const { createToken, isCreating } = useTokens();
  const router = useRouter();

  // Calculate usage stats
  const isUnlimited = usage?.maxTokens === -1;
  const currentCount = usage?.currentCount ?? 0;
  const maxTokens = usage?.maxTokens ?? 0;
  const isAtLimit = !isUnlimited && currentCount >= maxTokens;
  const isNearLimit = !isUnlimited && !isAtLimit && currentCount >= maxTokens - 1;
  const usagePercent = isUnlimited ? 0 : maxTokens > 0 ? Math.min((currentCount / maxTokens) * 100, 100) : 0;

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      permissions: [],
      scopeType: "PROJECT",
      scopeId: null,
      expiresAt: null,
    },
  });

  const scopeType = form.watch("scopeType");

  const onSubmit = React.useCallback(
    async (values: FormValues) => {
      // Calculate expiry date from the selected option
      const expirationOption = values.expiresAt;
      const expiresAt = expirationOption
        ? calculateExpiryDate(expirationOption)
        : null;

      // Validate scopeId requirement
      if (values.scopeType !== "ALL" && !values.scopeId) {
        form.setError("scopeId", {
          message: `Please select a ${values.scopeType.toLowerCase()}`,
        });
        return;
      }

      createToken(
        {
          name: values.name,
          permissions: values.permissions,
          scopeType: values.scopeType,
          scopeId: values.scopeId || null,
          expiresAt,
        },
        {
          onSuccess: (data) => {
            form.reset();
            onOpenChange(false);
            // The API returns token and name directly in the response
            onSuccess({
              token: (data as unknown as { token: string }).token,
              name: values.name
            });
          },
        }
      );
    },
    [createToken, form, onOpenChange, onSuccess]
  );

  // Reset form when dialog closes
  React.useEffect(() => {
    if (!open) {
      form.reset();
    }
  }, [open, form]);

  const showScopeSelector =
    scopeType === "ORGANIZATION" ||
    scopeType === "PROJECT" ||
    scopeType === "ENVIRONMENT";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create API Token</DialogTitle>
          <DialogDescription>
            Generate a new API token for CLI access, automation, or integrations.
            The token will only be shown once.
          </DialogDescription>
        </DialogHeader>

        {/* Token Usage Display - Task 7.12 */}
        {usage && (
          <div className="rounded-lg border bg-muted/50 p-4 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                Token usage ({usage.planName} plan)
              </span>
              <span className="font-medium">
                {isUnlimited ? (
                  <span className="text-green-600 dark:text-green-400">Unlimited</span>
                ) : (
                  <>
                    {currentCount} / {maxTokens}
                  </>
                )}
              </span>
            </div>
            {!isUnlimited && (
              <Progress
                value={usagePercent}
                className={`h-2 ${isAtLimit ? "[&>div]:bg-destructive" : isNearLimit ? "[&>div]:bg-yellow-500" : ""}`}
              />
            )}
          </div>
        )}

        {/* Upgrade Prompt when at limit - Task 7.13 */}
        {isAtLimit && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Token limit reached</AlertTitle>
            <AlertDescription className="space-y-2">
              <p>
                You&apos;ve reached the maximum of {maxTokens} token(s) on the {usage?.planName} plan.
                Revoke unused tokens or upgrade your plan to create more.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/dashboard/billing")}
                className="mt-2"
              >
                Upgrade Plan
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* Near limit warning */}
        {isNearLimit && (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Almost at limit</AlertTitle>
            <AlertDescription>
              You have {maxTokens - currentCount} token(s) remaining on your {usage?.planName} plan.
              Consider upgrading for more tokens.
            </AlertDescription>
          </Alert>
        )}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Name and Expiration - Side by Side */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Name Field */}
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="My API Token"
                        {...field}
                        disabled={isCreating}
                      />
                    </FormControl>
                    <FormDescription>
                      A descriptive name to identify this token
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Expiration Field */}
              <FormField
                control={form.control}
                name="expiresAt"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Expiration</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value || undefined}
                      disabled={isCreating}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select expiration period" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {EXPIRATION_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      When this token should expire
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Permissions and Scope Type - Side by Side */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Permissions Field */}
              <FormField
                control={form.control}
                name="permissions"
                render={() => (
                  <FormItem>
                    <FormLabel>Permissions</FormLabel>
                    <div className="space-y-2">
                      {(["READ", "WRITE", "ADMIN"] as const).map((permission) => (
                        <FormField
                          key={permission}
                          control={form.control}
                          name="permissions"
                          render={({ field }) => {
                            return (
                              <FormItem
                                key={permission}
                                className="flex flex-row items-start space-x-3 space-y-0"
                              >
                                <FormControl>
                                  <Checkbox
                                    checked={field.value?.includes(permission)}
                                    onCheckedChange={(checked) => {
                                      return checked
                                        ? field.onChange([
                                            ...field.value,
                                            permission,
                                          ])
                                        : field.onChange(
                                            field.value?.filter(
                                              (value) => value !== permission
                                            )
                                          );
                                    }}
                                    disabled={isCreating}
                                  />
                                </FormControl>
                                <div className="space-y-1 leading-none">
                                  <Label className="font-medium cursor-pointer">
                                    {permission}
                                  </Label>
                                  <p className="text-sm text-muted-foreground">
                                    {PERMISSION_DESCRIPTIONS[permission]}
                                  </p>
                                </div>
                              </FormItem>
                            );
                          }}
                        />
                      ))}
                    </div>
                    <FormDescription>
                      Select at least one permission
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Scope Type Field */}
              <FormField
                control={form.control}
                name="scopeType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Scope Type</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                      disabled={isCreating}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select scope type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="ALL">
                          All Organizations
                        </SelectItem>
                        <SelectItem value="ORGANIZATION">
                          Specific Organization
                        </SelectItem>
                        <SelectItem value="PROJECT">
                          <div className="flex items-center gap-2">
                            Specific Project
                            <Badge variant="secondary" className="text-xs">
                              Recommended
                            </Badge>
                          </div>
                        </SelectItem>
                        <SelectItem value="ENVIRONMENT">
                          Specific Environment
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Define the access scope for this token
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Broad Access Warning */}
            {scopeType === "ALL" && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Broad Access Warning</AlertTitle>
                <AlertDescription>
                  This token will have access to all organizations in your
                  account. Consider using a project or environment-scoped token
                  for better security.
                </AlertDescription>
              </Alert>
            )}

            {/* Project Scope Recommendation */}
            {scopeType === "PROJECT" && (
              <Alert>
                <ShieldCheck className="h-4 w-4" />
                <AlertTitle>Recommended Scope</AlertTitle>
                <AlertDescription>
                  Project-scoped tokens provide a good balance between security
                  and flexibility for most use cases.
                </AlertDescription>
              </Alert>
            )}

            {/* Scope Selector */}
            {showScopeSelector && (
              <FormField
                control={form.control}
                name="scopeId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Select {scopeType.charAt(0) + scopeType.slice(1).toLowerCase()}
                    </FormLabel>
                    <FormControl>
                      <ScopeSelector
                        scopeType={scopeType}
                        value={field.value || null}
                        onChange={field.onChange}
                        disabled={isCreating}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isCreating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isCreating || isAtLimit}>
                {isCreating ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating token...
                  </>
                ) : isAtLimit ? (
                  "Limit Reached"
                ) : (
                  "Create token"
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
