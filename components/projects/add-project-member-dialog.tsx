"use client";

import { useState } from "react";
import { Loader2, UserPlus, Users, Shield } from "lucide-react";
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
import { useAddProjectMember, type ProjectRole } from "@/hooks/use-project-members";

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

interface AddProjectMemberDialogProps {
  projectId: string;
  orgMembers: OrgMember[];
  existingMemberIds: string[];
  currentUserId: string;
}

const roleDescriptions: Record<ProjectRole, string> = {
  ADMIN: "Full project access + member management",
  MEMBER: "Can read and write secrets",
  VIEWER: "Can only view secrets",
};

export function AddProjectMemberDialog({
  projectId,
  orgMembers,
  existingMemberIds,
  currentUserId,
}: AddProjectMemberDialogProps) {
  const [open, setOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [selectedRole, setSelectedRole] = useState<ProjectRole>("MEMBER");

  const addMemberMutation = useAddProjectMember(projectId);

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
    if (!selectedUserId) return;

    addMemberMutation.mutate(
      {
        userId: selectedUserId,
        role: selectedRole,
      },
      {
        onSuccess: () => {
          setOpen(false);
          setSelectedUserId("");
          setSelectedRole("MEMBER");
        },
      }
    );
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
              <SelectTrigger id="member">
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
                    <SelectItem key={member.userId} value={member.userId}>
                      <div className="flex items-center gap-3 py-1">
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={member.user.image || undefined} />
                          <AvatarFallback className="text-xs">
                            {getInitials(member.user.name, member.user.email)}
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
            <Label htmlFor="role">Role</Label>
            <Select
              value={selectedRole}
              onValueChange={(value) => setSelectedRole(value as ProjectRole)}
            >
              <SelectTrigger id="role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ADMIN">
                  <div className="py-1">
                    <div className="flex items-center gap-2 font-medium">
                      <Shield className="h-4 w-4" />
                      <span>Admin</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {roleDescriptions.ADMIN}
                    </p>
                  </div>
                </SelectItem>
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
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={addMemberMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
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
                Add member
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
