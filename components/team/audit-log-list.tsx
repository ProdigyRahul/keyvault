"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
  UserPlus,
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
} from "lucide-react";
import { useCurrentOrg } from "@/hooks/use-current-org";

interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: any;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  } | null;
}

const ACTION_ICONS: Record<string, any> = {
  "member.invited": Mail,
  "member.joined": UserCheck,
  "member.removed": UserMinus,
  "member.role_changed": UserCog,
  "member.left": LogOut,
  "member.vault_key_finalized": Key,
  "project.member_added": FolderPlus,
  "project.member_removed": FolderMinus,
  "project.member_role_changed": Shield,
  "environment.member_added": FolderPlus,
  "environment.member_removed": FolderMinus,
  "environment.member_role_changed": Shield,
};

const ACTION_COLORS: Record<string, string> = {
  "member.invited": "text-blue-500",
  "member.joined": "text-green-500",
  "member.removed": "text-red-500",
  "member.role_changed": "text-orange-500",
  "member.left": "text-gray-500",
  "member.vault_key_finalized": "text-purple-500",
  "project.member_added": "text-blue-500",
  "project.member_removed": "text-red-500",
  "project.member_role_changed": "text-orange-500",
  "environment.member_added": "text-blue-500",
  "environment.member_removed": "text-red-500",
  "environment.member_role_changed": "text-orange-500",
};

function getActionMessage(log: AuditLog): string {
  const metadata = log.metadata as any;

  switch (log.action) {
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
    case "project.member_added":
      return `added ${metadata.userName} to project "${metadata.projectName}" as ${metadata.role}`;
    case "project.member_removed":
      return `removed ${metadata.userName} from project "${metadata.projectName}"`;
    case "project.member_role_changed":
      return `changed ${metadata.userName}'s role in "${metadata.projectName}" from ${metadata.fromRole} to ${metadata.toRole}`;
    case "environment.member_added":
      return `added ${metadata.userName} to environment "${metadata.environmentName}" as ${metadata.role}`;
    case "environment.member_removed":
      return `removed ${metadata.userName} from environment "${metadata.environmentName}"`;
    case "environment.member_role_changed":
      return `changed ${metadata.userName}'s role in "${metadata.environmentName}" from ${metadata.fromRole} to ${metadata.toRole}`;
    default:
      return log.action;
  }
}

function AuditLogItem({ log }: { log: AuditLog }) {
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
}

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

  const { data, isLoading } = useQuery({
    queryKey: ["audit-logs", currentOrg?.id, actionFilter],
    queryFn: async () => {
      if (!currentOrg?.id) return { logs: [], total: 0 };

      const params = new URLSearchParams();
      if (actionFilter !== "all") {
        params.append("action", actionFilter);
      }

      const res = await fetch(
        `/api/organizations/${currentOrg.id}/audit-logs?${params}`
      );
      if (!res.ok) throw new Error("Failed to fetch audit logs");
      return res.json();
    },
    enabled: !!currentOrg?.id,
  });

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

          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Filter by action" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Events</SelectItem>
              <SelectItem value="member.invited">Invitations</SelectItem>
              <SelectItem value="member.joined">Joins</SelectItem>
              <SelectItem value="member.removed">Removals</SelectItem>
              <SelectItem value="member.role_changed">Role Changes</SelectItem>
              <SelectItem value="member.left">Departures</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <AuditLogSkeleton />
        ) : data?.logs && data.logs.length > 0 ? (
          <div className="space-y-2">
            {data.logs.map((log: AuditLog) => (
              <AuditLogItem key={log.id} log={log} />
            ))}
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
