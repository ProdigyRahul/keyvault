"use client";

import { useState } from "react";
import { Trash2, Loader2 } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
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
import {
  type ProjectMember,
  type ProjectRole,
  useUpdateProjectMemberRole,
  useRemoveProjectMember,
} from "@/hooks/use-project-members";

interface ProjectMembersTableProps {
  members: ProjectMember[];
  projectId: string;
  canManage: boolean;
  currentUserId: string;
}

const roleColors: Record<ProjectRole, string> = {
  ADMIN: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
  MEMBER: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  VIEWER: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200",
};

const roleDescriptions: Record<ProjectRole, string> = {
  ADMIN: "Full project access + member management",
  MEMBER: "Can read and write secrets",
  VIEWER: "Can only view secrets",
};

export function ProjectMembersTable({
  members,
  projectId,
  canManage,
  currentUserId,
}: ProjectMembersTableProps) {
  const [removeUserId, setRemoveUserId] = useState<string | null>(null);

  const updateRoleMutation = useUpdateProjectMemberRole(projectId);
  const removeMemberMutation = useRemoveProjectMember(projectId);

  const handleRoleChange = (userId: string, newRole: ProjectRole) => {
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

  if (members.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        No project-specific members yet. All organization members can access this project.
      </div>
    );
  }

  return (
    <>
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
            {members.map((member) => {
              const isCurrentUser = member.userId === currentUserId;

              return (
                <TableRow key={member.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar>
                        <AvatarImage src={member.user.image || undefined} />
                        <AvatarFallback>
                          {getInitials(member.user.name, member.user.email)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="font-medium">
                          {member.user.name || member.user.email}
                          {isCurrentUser && (
                            <Badge variant="outline" className="ml-2">
                              You
                            </Badge>
                          )}
                        </div>
                        {member.user.name && (
                          <div className="text-sm text-muted-foreground">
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
                          handleRoleChange(member.userId, value as ProjectRole)
                        }
                        disabled={updateRoleMutation.isPending}
                      >
                        <SelectTrigger className="w-[180px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ADMIN">
                            <div>
                              <div className="font-medium">Admin</div>
                              <div className="text-xs text-muted-foreground">
                                {roleDescriptions.ADMIN}
                              </div>
                            </div>
                          </SelectItem>
                          <SelectItem value="MEMBER">
                            <div>
                              <div className="font-medium">Member</div>
                              <div className="text-xs text-muted-foreground">
                                {roleDescriptions.MEMBER}
                              </div>
                            </div>
                          </SelectItem>
                          <SelectItem value="VIEWER">
                            <div>
                              <div className="font-medium">Viewer</div>
                              <div className="text-xs text-muted-foreground">
                                {roleDescriptions.VIEWER}
                              </div>
                            </div>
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
                        {removeMemberMutation.isPending &&
                        removeMemberMutation.variables === member.userId ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4 text-destructive" />
                        )}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <AlertDialog
        open={removeUserId !== null}
        onOpenChange={(open) => !open && setRemoveUserId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove member from project?</AlertDialogTitle>
            <AlertDialogDescription>
              This member will lose access to this project and all its secrets.
              They will retain access to other projects they&apos;re part of.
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
