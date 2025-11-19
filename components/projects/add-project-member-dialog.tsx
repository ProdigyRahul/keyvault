"use client";

import { useState } from "react";
import { Loader2, UserPlus, Users, Shield, Eye } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import {
  useAddProjectMember,
  type ProjectRole,
} from "@/hooks/use-project-members";
import { useProjectVaultKey } from "@/hooks/use-project-vault-key";
import { wrapProjectKeyWithRSA } from "@/lib/projects/key-sharing";

interface OrgMember {
  id: string;
  userId: string;
  role: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  };
}

interface Environment {
  id: string;
  name: string;
  color: string;
}

interface AddProjectMemberDialogProps {
  projectId: string;
  orgMembers: OrgMember[];
  existingMemberIds: string[];
  currentUserId: string;
  environments: Environment[];
}

export function AddProjectMemberDialog({
  projectId,
  orgMembers,
  existingMemberIds,
  currentUserId,
  environments,
}: AddProjectMemberDialogProps) {
  const [open, setOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [selectedRole, setSelectedRole] = useState<ProjectRole>("MEMBER");
  const [isWrappingKey, setIsWrappingKey] = useState(false);
  const [selectedEnvironments, setSelectedEnvironments] = useState<string[]>([]);
  const [environmentRole, setEnvironmentRole] = useState<"MEMBER" | "VIEWER">("MEMBER");

  // Auto-update environment role based on project role
  // ADMIN → MEMBER (full access, forced)
  // VIEWER → VIEWER (read-only, forced)
  // MEMBER → user's choice (defaults to MEMBER)
  const effectiveEnvironmentRole: "MEMBER" | "VIEWER" =
    selectedRole === "VIEWER"
      ? "VIEWER"
      : selectedRole === "ADMIN"
      ? "MEMBER"
      : environmentRole;

  const addMemberMutation = useAddProjectMember(projectId);
  const { data: projectVaultKey } = useProjectVaultKey(projectId);

  const availableMembers = orgMembers.filter((member) => {
    // Exclude users already in project
    if (existingMemberIds.includes(member.userId)) return false;

    // Exclude current user (can't add yourself)
    if (member.userId === currentUserId) return false;

    // Exclude org OWNER/ADMIN (they have implicit full access)
    if (member.role === "OWNER" || member.role === "ADMIN") return false;

    return true;
  });

  const handleSubmit = async () => {
    if (!selectedUserId) {
      toast.error("Please select a member");
      return;
    }

    // Validate: At least one environment must be selected
    if (selectedEnvironments.length === 0) {
      toast.error("Please select at least one environment");
      return;
    }

    setIsWrappingKey(true);

    try {
      // Check if project vault key is available
      if (!projectVaultKey) {
        toast.error("Project vault key not available");
        setIsWrappingKey(false);
        return;
      }

      // Fetch recipient's RSA public key
      const recipientKeyRes = await fetch(`/api/users/${selectedUserId}/public-key`);
      if (!recipientKeyRes.ok) {
        const error = await recipientKeyRes.json();
        throw new Error(error.error || "Failed to fetch recipient's public key");
      }

      const { rsaPublicKeySpki } = await recipientKeyRes.json();

      if (!rsaPublicKeySpki) {
        throw new Error("Recipient does not have an RSA public key");
      }

      // Wrap project key with recipient's RSA public key
      const rsaWrappedProjectKeyB64 = await wrapProjectKeyWithRSA(
        projectVaultKey,
        rsaPublicKeySpki
      );

      // Add member with wrapped project key
      addMemberMutation.mutate(
        {
          userId: selectedUserId,
          role: selectedRole,
          rsaWrappedProjectKeyB64,
        },
        {
          onSuccess: async () => {
            // Step 2: Set environment access (grants selected, denies others)
            try {
              const grantRes = await fetch(
                `/api/projects/${projectId}/members/grant-environments`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    userId: selectedUserId,
                    environmentIds: selectedEnvironments,
                    role: effectiveEnvironmentRole,
                  }),
                }
              );

              if (!grantRes.ok) {
                const error = await grantRes.json();
                toast.error(
                  `Member added but environment access failed: ${error.error}`
                );
              } else {
                const data = await grantRes.json();
                const message =
                  data.granted > 0
                    ? `Member added with access to ${data.granted} environment(s), denied ${data.denied}`
                    : "Member added with no environment access";
                toast.success(message);
              }
            } catch (error) {
              toast.error("Member added but environment access failed");
            }

            // Reset form
            setOpen(false);
            setSelectedUserId("");
            setSelectedRole("MEMBER");
            setSelectedEnvironments([]);
            setEnvironmentRole("MEMBER");
          },
          onError: (error) => {
            toast.error(
              error instanceof Error
                ? error.message
                : "Failed to add member"
            );
          },
          onSettled: () => {
            setIsWrappingKey(false);
          },
        }
      );
    } catch (error) {
      console.error("Error wrapping project key:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to wrap project key"
      );
      setIsWrappingKey(false);
    }
  };

  const getInitials = (name: string | null, email: string) => {
    if (name) {
      return name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);
    }
    return email[0].toUpperCase();
  };

  const getRoleDisplay = (role: ProjectRole) => {
    const roleConfig = {
      ADMIN: { icon: Shield, label: "Admin" },
      MEMBER: { icon: UserPlus, label: "Member" },
      VIEWER: { icon: Users, label: "Viewer" },
    };
    const { icon: Icon, label } = roleConfig[role];
    return (
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4" />
        <span>{label}</span>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus className="mr-2 h-4 w-4" />
          Add member
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Add member to project</DialogTitle>
          <DialogDescription>
            Grant project access to an organization member. They&apos;ll be able
            to view and manage secrets based on their role.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="member">Member</Label>
            <Select value={selectedUserId} onValueChange={setSelectedUserId}>
              <SelectTrigger id="member" className="h-10">
                <SelectValue placeholder="Select a member" />
              </SelectTrigger>
              <SelectContent>
                {availableMembers.length === 0 ? (
                  <div className="p-6 text-center space-y-2">
                    <div className="flex justify-center">
                      <Users className="h-10 w-10 text-muted-foreground" />
                    </div>
                    <p className="text-sm text-muted-foreground">
                      All available members already have access.
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Organization owners and admins automatically have full
                      project access.
                    </p>
                  </div>
                ) : (
                  availableMembers.map((member) => (
                    <SelectItem
                      key={member.userId}
                      value={member.userId}
                      className="h-12"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar className="h-7 w-7">
                          <AvatarImage src={member.user.image || undefined} />
                          <AvatarFallback className="text-xs">
                            {getInitials(member.user.name, member.user.email)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="font-medium">
                          {member.user.name || member.user.email}
                        </span>
                      </div>
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="role">Role</Label>
            <Select
              value={selectedRole}
              onValueChange={(value) => setSelectedRole(value as ProjectRole)}
            >
              <SelectTrigger id="role" className="h-10">
                {getRoleDisplay(selectedRole)}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ADMIN" className="h-10">
                  {getRoleDisplay("ADMIN")}
                </SelectItem>
                <SelectItem value="MEMBER" className="h-10">
                  {getRoleDisplay("MEMBER")}
                </SelectItem>
                <SelectItem value="VIEWER" className="h-10">
                  {getRoleDisplay("VIEWER")}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Environment Access Section */}
          <div className="space-y-2">
            <Label>
              Environment Access <span className="text-destructive">*</span>
            </Label>
            <div className="text-xs text-muted-foreground mb-2">
              Select which environments this member can access. Unselected
              environments will be explicitly denied (member cannot view or
              access them).
            </div>

            {environments.length === 0 ? (
              <Card>
                <CardContent className="pt-4">
                  <p className="text-sm text-muted-foreground">
                    No environments available
                  </p>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* Environment Role Selector (conditional based on project role) */}
                {selectedRole === "ADMIN" ? (
                  <div className="text-sm text-muted-foreground mb-2 bg-blue-50 dark:bg-blue-950 p-2 rounded">
                    ℹ️ Project admins automatically get <strong>Member</strong>{" "}
                    access to selected environments (read + write)
                  </div>
                ) : selectedRole === "VIEWER" ? (
                  <div className="text-sm text-muted-foreground mb-2 bg-amber-50 dark:bg-amber-950 p-2 rounded">
                    ℹ️ Project viewers automatically get <strong>Viewer</strong>{" "}
                    access to selected environments (read-only)
                  </div>
                ) : (
                  <div className="flex items-center gap-2 mb-2">
                    <Label className="text-sm">Grant as:</Label>
                    <Select
                      value={environmentRole}
                      onValueChange={(value) =>
                        setEnvironmentRole(value as "MEMBER" | "VIEWER")
                      }
                    >
                      <SelectTrigger className="w-[140px] h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MEMBER">
                          <div className="flex items-center gap-2">
                            <Shield className="h-4 w-4" />
                            Member
                          </div>
                        </SelectItem>
                        <SelectItem value="VIEWER">
                          <div className="flex items-center gap-2">
                            <Eye className="h-4 w-4" />
                            Viewer
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <span className="text-xs text-muted-foreground">
                      (applies to all selected)
                    </span>
                  </div>
                )}

                {/* Environment Checkboxes */}
                <Card>
                  <CardContent className="pt-4 space-y-2 max-h-[200px] overflow-y-auto">
                    {environments.map((env) => (
                      <div
                        key={env.id}
                        className="flex items-center space-x-3"
                      >
                        <Checkbox
                          id={`env-${env.id}`}
                          checked={selectedEnvironments.includes(env.id)}
                          onCheckedChange={(checked) => {
                            setSelectedEnvironments((prev) =>
                              checked
                                ? [...prev, env.id]
                                : prev.filter((id) => id !== env.id)
                            );
                          }}
                        />
                        <Label
                          htmlFor={`env-${env.id}`}
                          className="flex items-center gap-2 cursor-pointer flex-1"
                        >
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: env.color }}
                          />
                          {env.name}
                        </Label>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={addMemberMutation.isPending || isWrappingKey}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={
              !selectedUserId ||
              addMemberMutation.isPending ||
              isWrappingKey ||
              availableMembers.length === 0
            }
          >
            {addMemberMutation.isPending || isWrappingKey ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {isWrappingKey ? "Wrapping keys..." : "Adding..."}
              </>
            ) : (
              <>
                <UserPlus className="mr-2 h-4 w-4" />
                Add member
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
