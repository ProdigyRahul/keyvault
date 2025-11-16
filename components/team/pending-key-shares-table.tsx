"use client";

import { useState } from "react";
import { Loader2, Key, AlertCircle } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useKeyShare } from "@/hooks/use-key-share";

interface PendingKeyShare {
  userId: string;
  name: string;
  email: string;
  image?: string;
  role: string;
  joinedAt?: string;
  hasVaultKey: boolean;
  hasPendingKeyShare: boolean;
}

interface PendingKeySharesTableProps {
  members: PendingKeyShare[];
  organizationId: string;
}

export function PendingKeySharesTable({
  members,
  organizationId,
}: PendingKeySharesTableProps) {
  const { createKeyShare, isCreatingShare } = useKeyShare(organizationId);
  const [processingUserId, setProcessingUserId] = useState<string | null>(null);

  const pendingMembers = members.filter(
    (m) => !m.hasVaultKey && !m.hasPendingKeyShare
  );

  if (pendingMembers.length === 0) {
    return null;
  }

  const handleCompleteShare = (userId: string) => {
    setProcessingUserId(userId);
    createKeyShare(
      { orgId: organizationId, recipientUserId: userId },
      {
        onSettled: () => setProcessingUserId(null),
      }
    );
  };

  return (
    <div className="space-y-4">
      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>
          {pendingMembers.length} member
          {pendingMembers.length !== 1 ? "s" : ""} waiting for a key share from
          an admin. Complete the share to grant access; access will be activated
          after the member logs in and finalizes their vault key.
        </AlertDescription>
      </Alert>

      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pendingMembers.map((member) => (
              <TableRow key={member.userId}>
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
                      <p className="font-medium">{member.name}</p>
                      <p className="text-sm text-muted-foreground">{member.email}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{member.role}</Badge>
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
                  <Badge variant="secondary" className="bg-yellow-500/10 text-yellow-700 border-yellow-500/20">
                    <Key className="mr-1 h-3 w-3" />
                    Pending Key Share
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    size="sm"
                    onClick={() => handleCompleteShare(member.userId)}
                    disabled={isCreatingShare || processingUserId === member.userId}
                  >
                    {processingUserId === member.userId ? (
                      <>
                        <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                        Sharing...
                      </>
                    ) : (
                      "Complete Share"
                    )}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
