"use client";

import { useState, memo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  UserCheck,
  UserMinus,
  UserCog,
  LogOut,
  Shield,
  Key,
  Activity,
  Mail,
  FolderPlus,
  FolderMinus,
  KeyRound,
  Lock,
  Unlock,
  Upload,
  FolderEdit,
  Layers,
  Building,
  Trash2,
  Archive,
  ArchiveRestore,
  Download,
  Loader2,
  ChevronDown,
  type LucideIcon,
} from "lucide-react";
import { useCurrentOrg } from "@/hooks/use-current-org";
import { Button } from "@/components/ui/button";
import { exportAuditLogsToCsv } from "@/lib/utils/csv-export";

interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  } | null;
}

const ACTION_ICONS: Record<string, LucideIcon> = {
  // Member events
  "member.invited": Mail,
  "member.joined": UserCheck,
  "member.removed": UserMinus,
  "member.role_changed": UserCog,
  "member.left": LogOut,
  "member.vault_key_finalized": Key,
  "member.invitation_declined": UserMinus,

  // Secret events
  "secret.created": Lock,
  "secret.updated": KeyRound,
  "secret.deleted": Trash2,
  "secret.accessed": Unlock,
  "secrets.bulk_imported": Upload,
  "secrets.exported": Download,

  // Project events
  "project.created": FolderPlus,
  "project.updated": FolderEdit,
  "project.deleted": Trash2,
  "project.archived": Archive,
  "project.restored": ArchiveRestore,
  "project.member_added": FolderPlus,
  "project.member_removed": FolderMinus,
  "project.member_role_changed": Shield,
  "project.key_share_completed": Key,

  // Environment events
  "environment.created": Layers,
  "environment.updated": Layers,
  "environment.member_added": FolderPlus,
  "environment.member_removed": FolderMinus,
  "environment.member_role_changed": Shield,
  "environment.access_granted": Layers,
  "environment.access_revoked": Layers,
  "environment.bulk_access_granted": Layers,

  // Organization events
  "organization.created": Building,
  "organization.updated": Building,
  "organization.deleted": Trash2,
};

const ACTION_COLORS: Record<string, string> = {
  // Member events
  "member.invited": "text-blue-500",
  "member.joined": "text-green-500",
  "member.removed": "text-red-500",
  "member.role_changed": "text-orange-500",
  "member.left": "text-gray-500",
  "member.vault_key_finalized": "text-purple-500",
  "member.invitation_declined": "text-gray-500",

  // Secret events
  "secret.created": "text-green-500",
  "secret.updated": "text-blue-500",
  "secret.deleted": "text-red-500",
  "secret.accessed": "text-gray-500",
  "secrets.bulk_imported": "text-purple-500",
  "secrets.exported": "text-blue-500",

  // Project events
  "project.created": "text-green-500",
  "project.updated": "text-blue-500",
  "project.deleted": "text-red-500",
  "project.archived": "text-orange-500",
  "project.restored": "text-green-500",
  "project.member_added": "text-blue-500",
  "project.member_removed": "text-red-500",
  "project.member_role_changed": "text-orange-500",
  "project.key_share_completed": "text-purple-500",

  // Environment events
  "environment.created": "text-green-500",
  "environment.updated": "text-blue-500",
  "environment.member_added": "text-blue-500",
  "environment.member_removed": "text-red-500",
  "environment.member_role_changed": "text-orange-500",
  "environment.access_granted": "text-green-500",
  "environment.access_revoked": "text-red-500",
  "environment.bulk_access_granted": "text-purple-500",

  // Organization events
  "organization.created": "text-green-500",
  "organization.updated": "text-blue-500",
  "organization.deleted": "text-red-500",
};

function getActionMessage(log: AuditLog): string {
  const metadata = log.metadata;
  if (!metadata) {
    return log.action;
  }

  switch (log.action) {
    // Member events
    case "member.invited":
      return `invited ${metadata.inviteeEmail} as ${metadata.role}`;
    case "member.joined":
      return `joined as ${metadata.role}`;
    case "member.removed":
      return `removed ${metadata.userName || "member"}`;
    case "member.role_changed":
      return `changed ${metadata.userName}'s role from ${metadata.fromRole} to ${metadata.toRole}`;
    case "member.left":
      return "left the organization";
    case "member.vault_key_finalized":
      return "completed key sharing setup";
    case "member.invitation_declined":
      return `invitation declined by ${metadata.inviteeEmail}`;

    // Secret events
    case "secret.created":
      return `created secret "${metadata.key}" in ${metadata.environmentName}`;
    case "secret.updated":
      return `updated secret "${metadata.key}" in ${metadata.environmentName}`;
    case "secret.deleted":
      return `deleted secret "${metadata.key}" from ${metadata.environmentName}`;
    case "secret.accessed":
      return `accessed secret "${metadata.key}" in ${metadata.environmentName}`;
    case "secrets.bulk_imported":
      return `imported ${metadata.importedCount} secrets to ${metadata.environmentName}`;
    case "secrets.exported":
      return `exported ${metadata.secretCount} secrets from ${metadata.environmentName}`;

    // Project events
    case "project.created":
      return `created project "${metadata.projectName}"`;
    case "project.updated":
      return `updated project "${metadata.newName || metadata.projectName}"`;
    case "project.deleted":
      return `deleted project "${metadata.projectName}"`;
    case "project.archived":
      return `archived project "${metadata.projectName}"`;
    case "project.restored":
      return `restored project "${metadata.projectName}"`;
    case "project.member_added":
      return `added ${metadata.userName} to project "${metadata.projectName}" as ${metadata.role}`;
    case "project.member_removed":
      return `removed ${metadata.userName} from project "${metadata.projectName}"`;
    case "project.member_role_changed":
      return `changed ${metadata.userName}'s role in "${metadata.projectName}" from ${metadata.fromRole} to ${metadata.toRole}`;
    case "project.key_share_completed":
      return `completed key sharing for project "${metadata.projectName}"`;

    // Environment events
    case "environment.created":
      return `created environment "${metadata.environmentName}"`;
    case "environment.updated":
      return `updated environment "${metadata.newName || metadata.environmentName}"`;
    case "environment.member_added":
      return `added ${metadata.userName} to environment "${metadata.environmentName}" as ${metadata.role}`;
    case "environment.member_removed":
      return `removed ${metadata.userName} from environment "${metadata.environmentName}"`;
    case "environment.member_role_changed":
      return `changed ${metadata.userName}'s role in "${metadata.environmentName}" from ${metadata.fromRole} to ${metadata.toRole}`;
    case "environment.access_granted":
      return `granted ${metadata.userName} access to "${metadata.environmentName}"`;
    case "environment.access_revoked":
      return `revoked ${metadata.userName}'s access to "${metadata.environmentName}"`;
    case "environment.bulk_access_granted":
      return `granted access to ${(metadata.environmentNames as string[] | undefined)?.length || 0} environments`;

    // Organization events
    case "organization.created":
      return `created organization "${metadata.organizationName}"`;
    case "organization.updated":
      return `updated organization to "${metadata.newName}"`;
    case "organization.deleted":
      return `deleted organization "${metadata.organizationName}"`;

    default:
      return log.action;
  }
}

// Memoized audit log item for performance with large lists
const AuditLogItem = memo(function AuditLogItem({ log }: { log: AuditLog }) {
  const Icon = ACTION_ICONS[log.action] || Activity;
  const iconColor = ACTION_COLORS[log.action] || "text-gray-500";

  return (
    <div className="flex items-start gap-4 p-4 hover:bg-muted/50 rounded-lg transition-colors">
      <div className={`mt-1 ${iconColor}`}>
        <Icon className="h-5 w-5" />
      </div>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {log.user ? (
              <>
                <Avatar className="h-6 w-6">
                  <AvatarImage src={log.user.image || undefined} />
                  <AvatarFallback className="text-xs">
                    {log.user.name?.[0] || log.user.email[0].toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="font-medium text-sm truncate">
                  {log.user.name || log.user.email}
                </span>
              </>
            ) : (
              <span className="font-medium text-sm text-muted-foreground">
                System
              </span>
            )}
          </div>

          <Badge variant="outline" className="text-xs whitespace-nowrap">
            {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
          </Badge>
        </div>

        <p className="text-sm text-muted-foreground">{getActionMessage(log)}</p>
      </div>
    </div>
  );
});

function AuditLogSkeleton() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-start gap-4 p-4">
          <Skeleton className="h-5 w-5 rounded" />
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-20" />
            </div>
            <Skeleton className="h-4 w-full max-w-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AuditLogList() {
  const { currentOrg } = useCurrentOrg();
  const [actionFilter, setActionFilter] = useState<string>("all");

  const {
    data,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["audit-logs", currentOrg?.id, actionFilter],
    queryFn: async ({ pageParam }) => {
      if (!currentOrg?.id) return { logs: [], total: 0, nextCursor: null, hasMore: false };

      const url = new URL(`/api/organizations/${currentOrg.id}/audit-logs`, window.location.origin);
      url.searchParams.set("limit", "20");
      if (pageParam) {
        url.searchParams.set("cursor", pageParam);
      }

      const res = await fetch(url.toString());
      if (!res.ok) throw new Error("Failed to fetch audit logs");
      const result = await res.json();

      // Client-side filtering by category
      if (actionFilter !== "all") {
        const filtered = result.logs.filter((log: AuditLog) => {
          // Handle "secrets.bulk_imported" which uses plural "secrets" prefix
          if (actionFilter === "secret") {
            return log.action.startsWith("secret.") || log.action.startsWith("secrets.");
          }
          return log.action.startsWith(`${actionFilter}.`);
        });
        return {
          logs: filtered,
          total: result.total,
          nextCursor: result.nextCursor,
          hasMore: result.hasMore
        };
      }

      return result;
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    initialPageParam: null as string | null,
    enabled: !!currentOrg?.id,
  });

  // Flatten all pages into a single array
  const allLogs = data?.pages.flatMap((page) => page.logs) || [];

  if (!currentOrg) return null;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>
              Team events and changes in the last 30 days
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (allLogs && currentOrg) {
                  exportAuditLogsToCsv(allLogs, currentOrg.name);
                }
              }}
              disabled={!allLogs || allLogs.length === 0}
            >
              <Download className="h-4 w-4 mr-2" />
              Export CSV
            </Button>

            <Select value={actionFilter} onValueChange={setActionFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Filter by category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Events</SelectItem>
                <SelectItem value="secret">Secrets</SelectItem>
                <SelectItem value="project">Projects</SelectItem>
                <SelectItem value="environment">Environments</SelectItem>
                <SelectItem value="organization">Organizations</SelectItem>
                <SelectItem value="member">Members</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <AuditLogSkeleton />
        ) : allLogs && allLogs.length > 0 ? (
          <div className="space-y-4">
            <div className="space-y-2">
              {allLogs.map((log: AuditLog) => (
                <AuditLogItem key={log.id} log={log} />
              ))}
            </div>

            {hasNextPage && (
              <div className="flex justify-center pt-4">
                <Button
                  variant="outline"
                  onClick={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                >
                  {isFetchingNextPage ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Loading more...
                    </>
                  ) : (
                    <>
                      <ChevronDown className="mr-2 h-4 w-4" />
                      Load More
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-12 text-muted-foreground">
            <Activity className="mx-auto h-12 w-12 mb-4 opacity-50" />
            <p className="text-sm">No activity found</p>
            {actionFilter !== "all" && (
              <p className="text-xs mt-2">Try changing the filter</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
