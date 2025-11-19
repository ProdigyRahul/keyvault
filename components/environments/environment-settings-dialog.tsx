"use client";

import { useState } from "react";
import { Loader2, Settings2, Trash2, UserPlus, Shield, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  useEnvironmentMembers,
  useAddEnvironmentMember,
  useUpdateEnvironmentMemberRole,
  useRemoveEnvironmentMember,
  type EnvironmentRole,
} from "@/hooks/use-environment-members";

interface ProjectMember {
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

interface EnvironmentSettingsDialogProps {
  environmentId: string;
  environmentName: string;
  environmentColor: string;
  projectMembers: ProjectMember[];
  canManage: boolean;
  currentUserId: string;
}

const roleColors: Record<EnvironmentRole, string> = {
  MEMBER: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  VIEWER: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200",
};

const roleDescriptions: Record<EnvironmentRole, string> = {
  MEMBER: "Can read and write secrets in this environment",
  VIEWER: "Can only view secrets in this environment",
};

export function EnvironmentSettingsDialog({
  environmentId,
  environmentName,
  environmentColor,
  projectMembers,
  canManage,
  currentUserId,
}: EnvironmentSettingsDialogProps) {
  const [open, setOpen] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [selectedRole, setSelectedRole] = useState<EnvironmentRole>("MEMBER");
  const [removeUserId, setRemoveUserId] = useState<string | null>(null);

  const { data: membersData, isLoading } = useEnvironmentMembers(
    open ? environmentId : null
  );
  const addMemberMutation = useAddEnvironmentMember(environmentId);
  const updateRoleMutation = useUpdateEnvironmentMemberRole(environmentId);
  const removeMemberMutation = useRemoveEnvironmentMember(environmentId);

  const existingMemberIds = membersData?.members.map((m) => m.userId) || [];
  const availableMembers = projectMembers.filter((member) => {
    // Exclude users already in environment
    if (existingMemberIds.includes(member.userId)) return false;
    
    // Exclude current user (can't add yourself)
    if (member.userId === currentUserId) return false;
    
    // Exclude org OWNER/ADMIN (they have implicit full access)
    if (member.role === "OWNER" || member.role === "ADMIN") return false;
    
    return true;
  });

  const handleAddMember = async () => {
    if (!selectedUserId) return;

    addMemberMutation.mutate(
      {
        userId: selectedUserId,
        role: selectedRole,
      },
      {
        onSuccess: () => {
          setShowAddMember(false);
          setSelectedUserId("");
          setSelectedRole("MEMBER");
        },
      }
    );
  };

  const handleRoleChange = (userId: string, newRole: EnvironmentRole) => {
    updateRoleMutation.mutate({ userId, role: newRole });
  };

  const handleRemove = (userId: string) => {
    setRemoveUserId(userId);
  };

  const confirmRemove = () => {
    if (removeUserId) {
      removeMemberMutation.mutate(removeUserId);
      setRemoveUserId(null);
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

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="ghost" size="sm">
            <Settings2 className="h-4 w-4" />
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <div
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: environmentColor }}
              />
              {environmentName} - Environment Settings
            </DialogTitle>
            <DialogDescription>
              Manage who has access to this specific environment. Environment
              restrictions further limit project access.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Members Section */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-lg">
                      Environment Members
                    </CardTitle>
                    <CardDescription>
                      {membersData?.members.length === 0
                        ? "No specific members. Only org owners/admins can access by default."
                        : `${membersData?.members.length || 0} members with specific access`}
                    </CardDescription>
                  </div>
                  {canManage && !showAddMember && (
                    <Button
                      size="sm"
                      onClick={() => setShowAddMember(true)}
                      disabled={availableMembers.length === 0}
                    >
                      <UserPlus className="mr-2 h-4 w-4" />
                      Add Member
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {showAddMember && (
                  <div className="mb-4 p-4 border rounded-lg space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="env-member">Member</Label>
                      <Select
                        value={selectedUserId}
                        onValueChange={setSelectedUserId}
                      >
                        <SelectTrigger id="env-member">
                          <SelectValue placeholder="Select a member" />
                        </SelectTrigger>
                        <SelectContent>
                          {availableMembers.length === 0 ? (
                            <div className="p-6 text-center space-y-2">
                              <div className="flex justify-center">
                                <Users className="h-10 w-10 text-muted-foreground" />
                              </div>
                              <p className="text-sm text-muted-foreground">
                                All project members already have environment
                                access.
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Org owners and admins automatically have full
                                access.
                              </p>
                            </div>
                          ) : (
                            availableMembers.map((member) => (
                              <SelectItem
                                key={member.userId}
                                value={member.userId}
                              >
                                <div className="flex items-center gap-3 py-1">
                                  <Avatar className="h-8 w-8">
                                    <AvatarImage
                                      src={member.user.image || undefined}
                                    />
                                    <AvatarFallback className="text-xs">
                                      {getInitials(
                                        member.user.name,
                                        member.user.email
                                      )}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div className="flex flex-col">
                                    <span className="font-medium text-sm">
                                      {member.user.name || member.user.email}
                                    </span>
                                    {member.user.name && (
                                      <span className="text-xs text-muted-foreground">
                                        {member.user.email}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="env-role">Role</Label>
                      <Select
                        value={selectedRole}
                        onValueChange={(value) =>
                          setSelectedRole(value as EnvironmentRole)
                        }
                      >
                        <SelectTrigger id="env-role">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="MEMBER">
                            <div className="py-1">
                              <div className="flex items-center gap-2 font-medium">
                                <UserPlus className="h-4 w-4" />
                                <span>Member</span>
                              </div>
                              <p className="text-xs text-muted-foreground mt-1">
                                {roleDescriptions.MEMBER}
                              </p>
                            </div>
                          </SelectItem>
                          <SelectItem value="VIEWER">
                            <div className="py-1">
                              <div className="flex items-center gap-2 font-medium">
                                <Users className="h-4 w-4" />
                                <span>Viewer</span>
                              </div>
                              <p className="text-xs text-muted-foreground mt-1">
                                {roleDescriptions.VIEWER}
                              </p>
                            </div>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={handleAddMember}
                        disabled={
                          !selectedUserId ||
                          addMemberMutation.isPending ||
                          availableMembers.length === 0
                        }
                      >
                        {addMemberMutation.isPending ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Adding...
                          </>
                        ) : (
                          <>
                            <UserPlus className="mr-2 h-4 w-4" />
                            Add Member
                          </>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setShowAddMember(false);
                          setSelectedUserId("");
                          setSelectedRole("MEMBER");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {isLoading ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : membersData?.members.length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground">
                    No environment-specific members. All project members can
                    access.
                  </div>
                ) : (
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Member</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {membersData?.members.map((member) => {
                          const isCurrentUser = member.userId === currentUserId;
                          return (
                            <TableRow key={member.id}>
                              <TableCell>
                                <div className="flex items-center gap-3">
                                  <Avatar className="h-8 w-8">
                                    <AvatarImage
                                      src={member.user.image || undefined}
                                    />
                                    <AvatarFallback>
                                      {getInitials(
                                        member.user.name,
                                        member.user.email
                                      )}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div>
                                    <div className="font-medium text-sm">
                                      {member.user.name || member.user.email}
                                      {isCurrentUser && (
                                        <Badge
                                          variant="outline"
                                          className="ml-2"
                                        >
                                          You
                                        </Badge>
                                      )}
                                    </div>
                                    {member.user.name && (
                                      <div className="text-xs text-muted-foreground">
                                        {member.user.email}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell>
                                {canManage && !isCurrentUser ? (
                                  <Select
                                    value={member.role}
                                    onValueChange={(value) =>
                                      handleRoleChange(
                                        member.userId,
                                        value as EnvironmentRole
                                      )
                                    }
                                    disabled={updateRoleMutation.isPending}
                                  >
                                    <SelectTrigger className="w-[160px]">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="MEMBER">
                                        Member
                                      </SelectItem>
                                      <SelectItem value="VIEWER">
                                        Viewer
                                      </SelectItem>
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <Badge className={roleColors[member.role]}>
                                    {member.role}
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell className="text-right">
                                {canManage && !isCurrentUser && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleRemove(member.userId)}
                                    disabled={removeMemberMutation.isPending}
                                  >
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Access Control Info */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-muted-foreground" />
                  <CardTitle className="text-lg">Access Control</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <p>
                  • Environment access is restricted by project access first
                </p>
                <p>
                  • If no environment members are set, only org owners/admins can
                  access
                </p>
                <p>
                  • Project members must be explicitly granted environment access
                </p>
                <p>
                  • Org owners and admins always have full access to all
                  environments
                </p>
              </CardContent>
            </Card>
          </div>
        </DialogContent>
      </Dialog>

      {/* Remove Confirmation Dialog */}
      <AlertDialog
        open={removeUserId !== null}
        onOpenChange={(open) => !open && setRemoveUserId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove member from environment?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This member will lose access to this environment&apos;s secrets.
              They will retain access to other environments they&apos;re part
              of.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeMemberMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmRemove}
              disabled={removeMemberMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {removeMemberMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Removing...
                </>
              ) : (
                "Remove"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
