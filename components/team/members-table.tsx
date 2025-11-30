"use client";

import { useState } from "react";
import {
  Loader2,
  MoreVertical,
  Shield,
  ShieldCheck,
  Eye,
  Crown,
  Trash2,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useTeamMembers } from "@/hooks/use-team-members";
import { useSession } from "@/lib/auth-client";

interface TeamMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  image?: string;
  role: string;
  joinedAt?: string;
  hasPendingProjectKeyShare: boolean;
  hasProjectAccess: boolean;
  hasKeypair: boolean;
}

interface MembersTableProps {
  members: TeamMember[];
  organizationId: string;
  currentUserRole: string;
}

export function MembersTable({
  members,
  organizationId,
  currentUserRole,
}: MembersTableProps) {
  const { data: session } = useSession();
  const { changeRole, isChangingRole, removeMember, isRemoving } =
    useTeamMembers(organizationId);
  const [removeDialogOpen, setRemoveDialogOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);
  const [actioningMemberId, setActioningMemberId] = useState<string | null>(
    null
  );

  const getRoleIcon = (role: string) => {
    switch (role) {
      case "OWNER":
        return <Crown className="h-4 w-4" />;
      case "ADMIN":
        return <ShieldCheck className="h-4 w-4" />;
      case "MEMBER":
        return <Shield className="h-4 w-4" />;
      case "VIEWER":
        return <Eye className="h-4 w-4" />;
      default:
        return null;
    }
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case "OWNER":
        return "bg-purple-500/10 text-purple-700 border-purple-500/20";
      case "ADMIN":
        return "bg-blue-500/10 text-blue-700 border-blue-500/20";
      case "MEMBER":
        return "bg-green-500/10 text-green-700 border-green-500/20";
      case "VIEWER":
        return "bg-gray-500/10 text-gray-700 border-gray-500/20";
      default:
        return "";
    }
  };

  const canChangeRole = currentUserRole === "OWNER";
  const canRemove = (memberRole: string) => {
    if (currentUserRole === "OWNER") return true;
    if (currentUserRole === "ADMIN") {
      return memberRole === "MEMBER" || memberRole === "VIEWER";
    }
    return false;
  };

  const handleChangeRole = (userId: string, newRole: string) => {
    setActioningMemberId(userId);
    changeRole(
      { orgId: organizationId, userId, role: newRole },
      {
        onSettled: () => setActioningMemberId(null),
      }
    );
  };

  const handleRemove = (member: TeamMember) => {
    setSelectedMember(member);
    setRemoveDialogOpen(true);
  };

  const confirmRemove = () => {
    if (selectedMember) {
      setActioningMemberId(selectedMember.userId);
      removeMember(
        { orgId: organizationId, userId: selectedMember.userId },
        {
          onSettled: () => {
            setActioningMemberId(null);
            setRemoveDialogOpen(false);
            setSelectedMember(null);
          },
        }
      );
    }
  };

  return (
    <>
      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Access</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((member) => {
              const isCurrentUser = member.userId === session?.user?.id;
              const showActions =
                !isCurrentUser && (canChangeRole || canRemove(member.role));

              return (
                <TableRow key={member.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={member.image} alt={member.name} />
                        <AvatarFallback>
                          {member.name
                            .split(" ")
                            .map((n) => n[0])
                            .join("")
                            .toUpperCase()
                            .slice(0, 2) || member.email[0].toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium">
                          {member.name} {isCurrentUser && "(You)"}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {member.email}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={getRoleBadgeColor(member.role)}
                    >
                      {getRoleIcon(member.role)}
                      <span className="ml-1">{member.role}</span>
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm text-muted-foreground">
                      {member.joinedAt
                        ? formatDistanceToNow(new Date(member.joinedAt), {
                            addSuffix: true,
                          })
                        : "Just now"}
                    </span>
                  </TableCell>
                  <TableCell>
                    {member.hasProjectAccess ? (
                      <Badge
                        variant="secondary"
                        className="bg-green-500/10 text-green-700 border-green-500/20"
                      >
                        Project Access
                      </Badge>
                    ) : member.hasPendingProjectKeyShare ? (
                      <Badge
                        variant="secondary"
                        className="bg-blue-500/10 text-blue-700 border-blue-500/20"
                      >
                        Processing access
                      </Badge>
                    ) : member.hasKeypair ? (
                      <Badge
                        variant="secondary"
                        className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                      >
                        Ready
                      </Badge>
                    ) : (
                      <Badge
                        variant="secondary"
                        className="bg-yellow-500/10 text-yellow-700 border-yellow-500/20"
                      >
                        Waiting for login
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {showActions && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={
                              (isChangingRole || isRemoving) &&
                              actioningMemberId === member.userId
                            }
                          >
                            {actioningMemberId === member.userId ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <MoreVertical className="h-4 w-4" />
                            )}
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Manage member</DropdownMenuLabel>
                          <DropdownMenuSeparator />

                          {canChangeRole && (
                            <DropdownMenuSub>
                              <DropdownMenuSubTrigger>
                                Change role
                              </DropdownMenuSubTrigger>
                              <DropdownMenuSubContent>
                                {["OWNER", "ADMIN", "MEMBER", "VIEWER"].map(
                                  (role) => (
                                    <DropdownMenuItem
                                      key={role}
                                      onClick={() =>
                                        handleChangeRole(member.userId, role)
                                      }
                                      disabled={role === member.role}
                                    >
                                      {getRoleIcon(role)}
                                      <span className="ml-2">{role}</span>
                                    </DropdownMenuItem>
                                  )
                                )}
                              </DropdownMenuSubContent>
                            </DropdownMenuSub>
                          )}

                          {canRemove(member.role) && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => handleRemove(member)}
                                className="text-destructive focus:text-destructive"
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Remove member
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Remove Confirmation Dialog */}
      <AlertDialog open={removeDialogOpen} onOpenChange={setRemoveDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove team member?</AlertDialogTitle>
            <AlertDialogDescription>
              {selectedMember?.name} will lose access to all secrets in this
              organization. Their created secrets will remain for audit
              purposes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemoving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmRemove}
              disabled={isRemoving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isRemoving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Removing...
                </>
              ) : (
                "Remove member"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
