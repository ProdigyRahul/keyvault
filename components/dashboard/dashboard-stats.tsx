"use client";

import { useQuery } from "@tanstack/react-query";
import { FolderOpen, Key, Users, Activity } from "lucide-react";
import { useOrganization } from "@/contexts/organization-context";
import { StatsCard } from "./stats-card";
import { ActivityFeed, type ActivityItem } from "./activity-feed";
import { cn } from "@/lib/utils";

interface ProjectWithSecretCount {
  id: string;
  _count?: {
    secrets: number;
  };
}

interface AuditLog {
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

interface DashboardStatsProps {
  className?: string;
}

export function DashboardStats({ className }: DashboardStatsProps) {
  const { currentOrganization, isLoading: isOrgLoading } = useOrganization();
  const currentOrgId = currentOrganization?.id;

  // Fetch projects to get total secrets count
  const { data: projectsData, isLoading: isProjectsLoading } = useQuery<{
    projects: ProjectWithSecretCount[];
  }>({
    queryKey: ["projects", currentOrgId],
    queryFn: async () => {
      if (!currentOrgId) return { projects: [] };
      const res = await fetch(`/api/projects?organizationId=${currentOrgId}`);
      if (!res.ok) throw new Error("Failed to fetch projects");
      return res.json();
    },
    enabled: !!currentOrgId,
  });

  // Fetch recent audit logs (limit 5)
  const { data: activityData, isLoading: isActivityLoading } = useQuery<{
    logs: AuditLog[];
  }>({
    queryKey: ["dashboard-activity", currentOrgId],
    queryFn: async () => {
      if (!currentOrgId) return { logs: [] };
      const res = await fetch(
        `/api/organizations/${currentOrgId}/audit-logs?limit=5`
      );
      // Graceful fallback for non-admin users (403)
      if (!res.ok) return { logs: [] };
      return res.json();
    },
    enabled: !!currentOrgId,
  });

  // Compute stats
  const totalProjects = currentOrganization?.projectCount ?? 0;
  const totalSecrets =
    projectsData?.projects?.reduce(
      (sum, p) => sum + (p._count?.secrets ?? 0),
      0
    ) ?? 0;
  const teamMembers = currentOrganization?.memberCount ?? 0;
  const recentLogs: ActivityItem[] = activityData?.logs ?? [];

  const isLoading = isOrgLoading || isProjectsLoading;

  return (
    <div className={cn("space-y-6", className)}>
      {/* Stats Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="Total Projects"
          value={totalProjects}
          description="Active projects"
          icon={FolderOpen}
          iconColor="text-blue-500"
          loading={isLoading}
          href="/dashboard/projects"
        />
        <StatsCard
          title="Total Secrets"
          value={totalSecrets}
          description="Across all projects"
          icon={Key}
          iconColor="text-amber-500"
          loading={isLoading}
        />
        <StatsCard
          title="Team Members"
          value={teamMembers}
          description="In your organization"
          icon={Users}
          iconColor="text-green-500"
          loading={isLoading}
          href="/dashboard/team"
        />
        <StatsCard
          title="Recent Activity"
          value={recentLogs.length > 0 ? recentLogs.length : "—"}
          description={
            recentLogs.length > 0 ? "Recent events" : "No recent events"
          }
          icon={Activity}
          iconColor="text-purple-500"
          loading={isActivityLoading}
        />
      </div>

      {/* Activity Feed */}
      <ActivityFeed
        items={recentLogs}
        loading={isActivityLoading}
        maxItems={5}
      />
    </div>
  );
}
