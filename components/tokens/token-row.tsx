"use client";

import { useState } from "react";
import { formatDistanceToNow, differenceInDays } from "date-fns";
import { MoreHorizontal, RefreshCw, Trash2, RotateCcw, Clock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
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

interface ApiToken {
  id: string;
  name: string;
  tokenPrefix: string;
  permissions: ("READ" | "WRITE" | "ADMIN")[];
  scopeType: "ALL" | "ORGANIZATION" | "PROJECT" | "ENVIRONMENT";
  scopeId: string | null;
  scopeName: string | null;
  expiresAt: string | null;
  lastUsedAt: string | null;
  lastUsedSource: "CLI" | "API" | "INTEGRATION" | null;
  usageCount: number;
  revokedAt: string | null;
  createdAt: string;
  isExpired: boolean;
  isRevoked: boolean;
}

interface TokenRowProps {
  token: ApiToken;
  onRevoke: () => void;
  onRotate: () => Promise<void>;
  onRestore: () => void;
  isRevoking: boolean;
  isRotating: boolean;
  isRestoring: boolean;
  showRestoreOption?: boolean;
}

const getPermissionBadgeClass = (permission: "READ" | "WRITE" | "ADMIN") => {
  switch (permission) {
    case "READ":
      return "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100";
    case "WRITE":
      return "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100";
    case "ADMIN":
      return "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100";
  }
};

const getStatusBadge = (token: ApiToken) => {
  if (token.isRevoked) {
    return {
      label: "Revoked",
      className: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100",
    };
  }
  if (token.isExpired) {
    return {
      label: "Expired",
      className:
        "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-100",
    };
  }
  return {
    label: "Active",
    className: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100",
  };
};

const getScopeLabel = (token: ApiToken) => {
  if (token.scopeType === "ALL") {
    return "All Resources";
  }
  if (token.scopeName) {
    return `${token.scopeType.charAt(0)}${token.scopeType.slice(1).toLowerCase()}: ${token.scopeName}`;
  }
  return token.scopeType;
};

export function TokenRow({
  token,
  onRevoke,
  onRotate,
  onRestore,
  isRevoking,
  isRotating,
  isRestoring,
  showRestoreOption = false,
}: TokenRowProps) {
  const [showRevokeDialog, setShowRevokeDialog] = useState(false);
  const [showRestoreDialog, setShowRestoreDialog] = useState(false);
  const statusBadge = getStatusBadge(token);
  const isDisabled = token.isRevoked || token.isExpired;

  // Calculate days until deletion for revoked tokens
  const getDaysUntilDeletion = () => {
    if (!token.revokedAt) return null;
    const revokedDate = new Date(token.revokedAt);
    const daysSinceRevoked = differenceInDays(new Date(), revokedDate);
    return Math.max(0, 30 - daysSinceRevoked);
  };

  const daysUntilDeletion = getDaysUntilDeletion();

  const handleRevokeConfirm = () => {
    onRevoke();
    setShowRevokeDialog(false);
  };

  const handleRestoreConfirm = () => {
    onRestore();
    setShowRestoreDialog(false);
  };

  return (
    <>
      <div className="flex items-center justify-between p-4">
        {/* Left side */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-1">
            <span className="font-medium">{token.name}</span>
            <span className="font-mono text-sm text-muted-foreground">
              {token.tokenPrefix}***
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Permission badges */}
            {token.permissions.map((permission) => (
              <Badge
                key={permission}
                variant="secondary"
                className={getPermissionBadgeClass(permission)}
              >
                {permission}
              </Badge>
            ))}

            {/* Scope badge */}
            <Badge variant="secondary">{getScopeLabel(token)}</Badge>

            {/* Status badge */}
            <Badge variant="secondary" className={statusBadge.className}>
              {statusBadge.label}
            </Badge>

            {/* Deletion warning for revoked tokens */}
            {token.isRevoked && daysUntilDeletion !== null && (
              <Badge
                variant="outline"
                className="border-amber-500 text-amber-600 dark:text-amber-400 gap-1"
              >
                <Clock className="h-3 w-3" />
                Deletes in {daysUntilDeletion} day{daysUntilDeletion !== 1 ? "s" : ""}
              </Badge>
            )}
          </div>
        </div>

        {/* Right side */}
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-end gap-1 text-sm text-muted-foreground">
            <span>
              {token.usageCount > 0
                ? `Used ${token.usageCount} time${token.usageCount === 1 ? "" : "s"}`
                : "Never used"}
            </span>
            {token.lastUsedAt && (
              <span>
                Last used{" "}
                {formatDistanceToNow(new Date(token.lastUsedAt), {
                  addSuffix: true,
                })}
              </span>
            )}
            {token.revokedAt && (
              <span className="text-amber-600 dark:text-amber-400">
                Revoked{" "}
                {formatDistanceToNow(new Date(token.revokedAt), {
                  addSuffix: true,
                })}
              </span>
            )}
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon">
                <MoreHorizontal className="h-4 w-4" />
                <span className="sr-only">Open menu</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {showRestoreOption && token.isRevoked ? (
                <>
                  <DropdownMenuItem
                    onClick={() => setShowRestoreDialog(true)}
                    disabled={token.isExpired || isRestoring}
                    className="text-green-600 focus:text-green-600"
                  >
                    <RotateCcw className="mr-2 h-4 w-4" />
                    Restore
                  </DropdownMenuItem>
                </>
              ) : (
                <>
                  <DropdownMenuItem
                    onClick={onRotate}
                    disabled={isDisabled || isRotating}
                  >
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Rotate
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => setShowRevokeDialog(true)}
                    disabled={token.isRevoked || isRevoking}
                    className="text-red-600 focus:text-red-600"
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Revoke
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Revoke Dialog */}
      <AlertDialog open={showRevokeDialog} onOpenChange={setShowRevokeDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke API Token</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to revoke &quot;{token.name}&quot;? Any
              services using this token will lose access immediately. You can
              restore the token within 30 days before it&apos;s permanently
              deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRevokeConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Revoke Token
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Restore Dialog */}
      <AlertDialog open={showRestoreDialog} onOpenChange={setShowRestoreDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore API Token</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to restore &quot;{token.name}&quot;? This
              will re-enable the token and any services with this token will
              regain access.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRestoreConfirm}
              className="bg-green-600 text-white hover:bg-green-700"
            >
              Restore Token
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
