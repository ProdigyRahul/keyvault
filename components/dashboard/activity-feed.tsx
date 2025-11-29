"use client";

import { memo } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface ActivityItem {
  id: string;
  action: string;
  entityType: string;
  createdAt: string;
  user: {
    name: string | null;
    email: string;
  } | null;
  metadata?: Record<string, unknown> | null;
}

interface ActivityFeedProps {
  items: ActivityItem[];
  loading?: boolean;
  maxItems?: number;
  emptyMessage?: string;
  className?: string;
}

const ACTION_ICONS: Record<string, LucideIcon> = {
  "member.invited": Mail,
  "member.joined": UserCheck,
  "member.removed": UserMinus,
  "member.role_changed": UserCog,
  "member.left": LogOut,
  "member.vault_key_finalized": Key,
  "member.invitation_declined": UserMinus,
  "secret.created": Lock,
  "secret.updated": KeyRound,
  "secret.deleted": Trash2,
  "secret.accessed": Unlock,
  "secrets.bulk_imported": Upload,
  "project.created": FolderPlus,
  "project.updated": FolderEdit,
  "project.deleted": Trash2,
  "project.archived": Archive,
  "project.restored": ArchiveRestore,
  "project.member_added": FolderPlus,
  "project.member_removed": FolderMinus,
  "project.member_role_changed": Shield,
  "project.key_share_completed": Key,
  "environment.created": Layers,
  "environment.updated": Layers,
  "environment.member_added": FolderPlus,
  "environment.member_removed": FolderMinus,
  "environment.member_role_changed": Shield,
  "environment.access_granted": Layers,
  "environment.access_revoked": Layers,
  "environment.bulk_access_granted": Layers,
  "organization.created": Building,
  "organization.updated": Building,
  "organization.deleted": Trash2,
};

const ACTION_COLORS: Record<string, string> = {
  "member.invited": "text-blue-500",
  "member.joined": "text-green-500",
  "member.removed": "text-red-500",
  "member.role_changed": "text-orange-500",
  "member.left": "text-gray-500",
  "member.vault_key_finalized": "text-purple-500",
  "member.invitation_declined": "text-gray-500",
  "secret.created": "text-green-500",
  "secret.updated": "text-blue-500",
  "secret.deleted": "text-red-500",
  "secret.accessed": "text-gray-500",
  "secrets.bulk_imported": "text-purple-500",
  "project.created": "text-green-500",
  "project.updated": "text-blue-500",
  "project.deleted": "text-red-500",
  "project.archived": "text-orange-500",
  "project.restored": "text-green-500",
  "project.member_added": "text-blue-500",
  "project.member_removed": "text-red-500",
  "project.member_role_changed": "text-orange-500",
  "project.key_share_completed": "text-purple-500",
  "environment.created": "text-green-500",
  "environment.updated": "text-blue-500",
  "environment.member_added": "text-blue-500",
  "environment.member_removed": "text-red-500",
  "environment.member_role_changed": "text-orange-500",
  "environment.access_granted": "text-green-500",
  "environment.access_revoked": "text-red-500",
  "environment.bulk_access_granted": "text-purple-500",
  "organization.created": "text-green-500",
  "organization.updated": "text-blue-500",
  "organization.deleted": "text-red-500",
};

function formatActionLabel(action: string): string {
  return action
    .replace(/\./g, " ")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const ActivityItemRow = memo(function ActivityItemRow({
  item,
}: {
  item: ActivityItem;
}) {
  const Icon = ACTION_ICONS[item.action] || Activity;
  const color = ACTION_COLORS[item.action] || "text-muted-foreground";
  const userName = item.user?.name || item.user?.email?.split("@")[0] || "System";

  return (
    <div className="flex items-start gap-3 py-2">
      <div className={cn("mt-0.5", color)}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm truncate">
          <span className="font-medium">{userName}</span>{" "}
          <span className="text-muted-foreground">
            {formatActionLabel(item.action).toLowerCase()}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
        </p>
      </div>
    </div>
  );
});

export function ActivityFeed({
  items,
  loading = false,
  maxItems = 5,
  emptyMessage = "No recent activity",
  className,
}: ActivityFeedProps) {
  const displayItems = items.slice(0, maxItems);

  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">Recent Activity</CardTitle>
            <CardDescription>Latest actions in your organization</CardDescription>
          </div>
          <Link
            href="/dashboard/team?tab=activity"
            className="text-sm text-primary hover:underline"
          >
            View all
          </Link>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-start gap-3 py-2">
                <Skeleton className="h-4 w-4 mt-0.5" />
                <div className="flex-1 space-y-1">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : displayItems.length > 0 ? (
          <div className="divide-y">
            {displayItems.map((item) => (
              <ActivityItemRow key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <Activity className="h-8 w-8 text-muted-foreground mb-2" />
            <p className="text-sm text-muted-foreground">{emptyMessage}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
