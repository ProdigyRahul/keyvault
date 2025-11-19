"use client";

import { useState } from "react";
import { Mail, Check, X } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useInvitations } from "@/hooks/use-invitations";
import { useRouter } from "next/navigation";

export function InviteNotifications() {
  const router = useRouter();
  const { myInvitations, isLoadingMyInvitations, acceptInvitation, declineInvitation } =
    useInvitations();
  const [open, setOpen] = useState(false);

  const pendingInvites = (myInvitations ?? []).filter((inv) => {
    const isExpired = new Date(inv.expiresAt) < new Date();
    return !isExpired;
  });

  const hasInvites = pendingInvites.length > 0;

  const handleAccept = (token: string) => {
    acceptInvitation(token, {
      onSuccess: (data) => {
        // Show success toast with message from API
        if (data.message) {
          toast.success(data.message);
        }
        setOpen(false);
      },
    });
  };

  const handleDecline = (token: string) => {
    declineInvitation(token);
  };

  const handleViewInvite = (token: string) => {
    setOpen(false);
    router.push(`/verify-invite/${token}`);
  };

  if (isLoadingMyInvitations) {
    return null;
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Mail className="h-5 w-5" />
          {hasInvites && (
            <Badge
              variant="destructive"
              className="absolute -right-1 -top-1 h-5 w-5 rounded-full p-0 text-xs flex items-center justify-center"
            >
              {pendingInvites.length}
            </Badge>
          )}
          <span className="sr-only">
            {hasInvites
              ? `${pendingInvites.length} pending invitation${pendingInvites.length !== 1 ? "s" : ""}`
              : "No pending invitations"}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel>Pending Invitations</DropdownMenuLabel>
        <DropdownMenuSeparator />

        {pendingInvites.length === 0 ? (
          <div className="py-6 text-center text-sm text-muted-foreground">
            No pending invitations
          </div>
        ) : (
          <ScrollArea className="max-h-[400px]">
            {pendingInvites.map((invite) => (
              <div
                key={invite.id}
                className="px-2 py-3 hover:bg-muted/50 rounded-md cursor-pointer"
                onClick={() => handleViewInvite(invite.token)}
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium line-clamp-1">
                      {invite.organization?.name || "Organization"}
                    </p>
                    <Badge variant="outline" className="text-xs shrink-0">
                      {invite.role}
                    </Badge>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    Invited by {invite.invitedBy?.name || invite.invitedBy?.email || "Unknown"}
                  </p>

                  <p className="text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(invite.createdAt), {
                      addSuffix: true,
                    })}
                  </p>

                  <div className="flex gap-2 mt-2" onClick={(e) => e.stopPropagation()}>
                    <Button
                      size="sm"
                      variant="default"
                      className="h-7 text-xs flex-1"
                      onClick={() => handleAccept(invite.token)}
                    >
                      <Check className="h-3 w-3 mr-1" />
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs flex-1"
                      onClick={() => handleDecline(invite.token)}
                    >
                      <X className="h-3 w-3 mr-1" />
                      Decline
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </ScrollArea>
        )}

        {pendingInvites.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="cursor-pointer justify-center text-sm"
              onSelect={() => {
                setOpen(false);
                router.push("/dashboard/team");
              }}
            >
              View all invitations
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
