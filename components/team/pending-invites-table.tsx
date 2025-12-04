"use client";

import { useState } from "react";
import { Loader2, Mail, MoreVertical, RefreshCw, X, Clock } from "lucide-react";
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useInvitations } from "@/hooks/use-invitations";

interface Invitation {
  id: string;
  inviteeEmail: string;
  role: string;
  status: string;
  expiresAt: string;
  createdAt: string;
  invitedBy?: {
    name: string;
    email: string;
    image?: string;
  };
}

interface PendingInvitesTableProps {
  invitations: Invitation[];
  organizationId: string;
}

export function PendingInvitesTable({
  invitations,
  organizationId,
}: PendingInvitesTableProps) {
  const { resendInvitation, isResending, cancelInvitation, isCancelling } =
    useInvitations(organizationId);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [selectedInvite, setSelectedInvite] = useState<string | null>(null);
  const [actioningInviteId, setActioningInviteId] = useState<string | null>(null);

  const pendingInvites = invitations.filter((inv) => inv.status === "PENDING");

  if (pendingInvites.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4 border-2 border-dashed rounded-lg">
        <Mail className="h-12 w-12 text-muted-foreground mb-4" />
        <h3 className="text-lg font-semibold mb-2">No pending invitations</h3>
        <p className="text-muted-foreground text-center max-w-md">
          All invitations have been accepted or cancelled. Use the &quot;Invite Team Member&quot;
          button to send new invitations.
        </p>
      </div>
    );
  }

  const handleResend = (inviteId: string) => {
    setActioningInviteId(inviteId);
    resendInvitation(
      { orgId: organizationId, inviteId },
      {
        onSettled: () => setActioningInviteId(null),
      }
    );
  };

  const handleCancel = (inviteId: string) => {
    setSelectedInvite(inviteId);
    setCancelDialogOpen(true);
  };

  const confirmCancel = () => {
    if (selectedInvite) {
      setActioningInviteId(selectedInvite);
      cancelInvitation(
        { orgId: organizationId, inviteId: selectedInvite },
        {
          onSettled: () => {
            setActioningInviteId(null);
            setCancelDialogOpen(false);
            setSelectedInvite(null);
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
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Invited By</TableHead>
              <TableHead>Sent</TableHead>
              <TableHead>Expires</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pendingInvites.map((invite) => {
              const isExpired = new Date(invite.expiresAt) < new Date();
              return (
                <TableRow key={invite.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback>
                          {invite.inviteeEmail[0].toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="font-medium">{invite.inviteeEmail}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{invite.role}</Badge>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm text-muted-foreground">
                      {invite.invitedBy?.name || invite.invitedBy?.email || "Unknown"}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm text-muted-foreground">
                      {formatDistanceToNow(new Date(invite.createdAt), {
                        addSuffix: true,
                      })}
                    </span>
                  </TableCell>
                  <TableCell>
                    {isExpired ? (
                      <Badge variant="destructive" className="text-xs">
                        <Clock className="mr-1 h-3 w-3" />
                        Expired
                      </Badge>
                    ) : (
                      <span className="text-sm text-muted-foreground">
                        {formatDistanceToNow(new Date(invite.expiresAt), {
                          addSuffix: true,
                        })}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={
                            (isResending || isCancelling) &&
                            actioningInviteId === invite.id
                          }
                        >
                          {actioningInviteId === invite.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <MoreVertical className="h-4 w-4" />
                          )}
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => handleResend(invite.id)}>
                          <RefreshCw className="mr-2 h-4 w-4" />
                          Resend invitation
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => handleCancel(invite.id)}
                          className="text-destructive focus:text-destructive"
                        >
                          <X className="mr-2 h-4 w-4" />
                          Cancel invitation
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Cancel Confirmation Dialog */}
      <AlertDialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel invitation?</AlertDialogTitle>
            <AlertDialogDescription>
              This will prevent the invited person from joining your organization using this
              invitation link.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCancelling}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmCancel}
              disabled={isCancelling}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isCancelling ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Cancelling...
                </>
              ) : (
                "Cancel invitation"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
