"use client";

import { useSyncExternalStore, useCallback } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  ChevronRight,
  ExternalLink,
  X,
  FolderPlus,
  KeyRound,
  Users,
  BookOpen,
} from "lucide-react";
import { useOrganization } from "@/contexts/organization-context";
import { useSession } from "@/lib/auth-client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface ChecklistItem {
  id: string;
  title: string;
  description: string;
  href: string;
  linkText: string;
  isComplete: boolean;
  isExternal?: boolean;
  icon: React.ElementType;
  showFor?: "solo" | "company" | "all";
  comingSoon?: boolean;
}

interface ProjectWithSecretCount {
  id: string;
  _count?: {
    secrets: number;
  };
}

const STORAGE_KEY_DISMISSED = "keyvault-getting-started-dismissed";

// Custom hook for localStorage with SSR support
function useLocalStorageValue(key: string): [boolean, (value: boolean) => void] {
  const subscribe = useCallback(
    (callback: () => void) => {
      const handler = (e: StorageEvent) => {
        if (e.key === key) callback();
      };
      window.addEventListener("storage", handler);
      return () => window.removeEventListener("storage", handler);
    },
    [key]
  );

  const getSnapshot = useCallback(() => {
    return localStorage.getItem(key) === "true";
  }, [key]);

  const getServerSnapshot = useCallback(() => false, []);

  const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setValue = useCallback(
    (newValue: boolean) => {
      localStorage.setItem(key, String(newValue));
      // Trigger re-render by dispatching storage event
      window.dispatchEvent(new StorageEvent("storage", { key }));
    },
    [key]
  );

  return [value, setValue];
}

// Hook to detect if we're mounted (client-side)
function useIsMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}

export function GettingStarted() {
  const { data: session } = useSession();
  const { currentOrganization, isLoading: isOrgLoading } = useOrganization();
  const currentOrgId = currentOrganization?.id;

  const isMounted = useIsMounted();
  const [isDismissed, setIsDismissed] = useLocalStorageValue(STORAGE_KEY_DISMISSED);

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
    enabled: !!currentOrgId && !isDismissed,
  });

  // Compute stats
  const totalProjects = currentOrganization?.projectCount ?? 0;
  const totalSecrets =
    projectsData?.projects?.reduce(
      (sum, p) => sum + (p._count?.secrets ?? 0),
      0
    ) ?? 0;
  const teamMembers = currentOrganization?.memberCount ?? 0;
  const userType = session?.user ? (session.user as { userType?: string }).userType : null;

  const isLoading = isOrgLoading || isProjectsLoading;

  // Build checklist items
  const allItems: ChecklistItem[] = [
    {
      id: "create-project",
      title: "Create your first project",
      description: "Projects organize your secrets by application",
      href: "/dashboard/projects",
      linkText: totalProjects > 0 ? "View projects" : "Create project",
      isComplete: totalProjects > 0,
      icon: FolderPlus,
      showFor: "all",
    },
    {
      id: "add-secret",
      title: "Add your first secret",
      description: "Store API keys, database URLs, and sensitive configs",
      href: "/dashboard/projects",
      linkText: totalSecrets > 0 ? "View secrets" : "Add secret",
      isComplete: totalSecrets > 0,
      icon: KeyRound,
      showFor: "all",
    },
    {
      id: "invite-member",
      title: "Invite a team member",
      description: "Collaborate securely with your team",
      href: "/dashboard/team",
      linkText: teamMembers > 1 ? "View team" : "Invite member",
      isComplete: teamMembers > 1,
      icon: Users,
      showFor: "company",
    },
    {
      id: "explore-docs",
      title: "Explore the documentation",
      description: "Learn about CLI, SDK, and integrations",
      href: "#",
      linkText: "Coming soon",
      isComplete: false,
      isExternal: true,
      icon: BookOpen,
      showFor: "all",
      comingSoon: true,
    },
  ];

  // Filter items based on user type
  const filteredItems = allItems.filter(
    (item) => item.showFor === "all" || item.showFor === userType
  );

  // Only count actionable items (exclude comingSoon) for progress
  const actionableItems = filteredItems.filter((i) => !i.comingSoon);
  const completedCount = actionableItems.filter((i) => i.isComplete).length;
  const totalCount = actionableItems.length;
  const progress = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;
  const allComplete = completedCount === totalCount;

  const handleDismiss = () => {
    setIsDismissed(true);
  };

  // Don't render until mounted (to avoid hydration mismatch with localStorage)
  if (!isMounted) {
    return null;
  }

  // Don't render if dismissed
  if (isDismissed) {
    return null;
  }

  // Show skeleton while loading
  if (isLoading) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-8 w-8 rounded" />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Skeleton className="h-2 w-full" />
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-start gap-3 py-2">
                <Skeleton className="h-5 w-5 rounded-full" />
                <div className="flex-1 space-y-1">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-64" />
                </div>
                <Skeleton className="h-8 w-24 rounded" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <div className="space-y-1">
          <CardTitle className="text-lg font-semibold">
            {allComplete ? "Setup Complete" : "Getting Started"}
          </CardTitle>
          {allComplete && (
            <p className="text-sm text-muted-foreground">
              You&apos;re all set up and ready to go
            </p>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleDismiss}
          className="h-8 w-8 p-0"
          aria-label="Dismiss getting started guide"
        >
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Progress Section */}
        <div className="space-y-1">
          <Progress
            value={progress}
            className={cn("h-2", allComplete && "[&>div]:bg-green-500")}
          />
          <p className="text-xs text-muted-foreground">
            {completedCount} of {totalCount} complete
          </p>
        </div>

        {/* Checklist Items */}
        <div className="space-y-1">
          {filteredItems.map((item) => (
            <ChecklistItemRow key={item.id} item={item} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

interface ChecklistItemRowProps {
  item: ChecklistItem;
}

function ChecklistItemRow({ item }: ChecklistItemRowProps) {
  const Icon = item.icon;

  // Coming soon items are not interactive
  if (item.comingSoon) {
    return (
      <div className="flex items-center gap-3 py-2 px-2 rounded-md opacity-60">
        {/* Status Icon - empty circle */}
        <div className="shrink-0">
          <div className="h-6 w-6 rounded-full border-2 border-muted-foreground/30 flex items-center justify-center">
            <Icon className="h-3 w-3 text-muted-foreground/50" />
          </div>
        </div>

        {/* Text Content */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium leading-none text-muted-foreground">
            {item.title}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {item.description}
          </p>
        </div>

        {/* Coming Soon Badge */}
        <Badge variant="secondary" className="text-xs shrink-0">
          Coming soon
        </Badge>
      </div>
    );
  }

  const content = (
    <div className="flex items-center gap-3 py-2 px-2 rounded-md hover:bg-muted/50 transition-colors group">
      {/* Status Icon */}
      <div className="shrink-0">
        {item.isComplete ? (
          <div className="h-6 w-6 rounded-full bg-green-500/10 flex items-center justify-center">
            <Check className="h-3.5 w-3.5 text-green-500" />
          </div>
        ) : (
          <div className="h-6 w-6 rounded-full border-2 border-muted-foreground/30 flex items-center justify-center">
            <Icon className="h-3 w-3 text-muted-foreground/50" />
          </div>
        )}
      </div>

      {/* Text Content */}
      <div className="flex-1 min-w-0">
        <p
          className={cn(
            "text-sm font-medium leading-none",
            item.isComplete && "text-muted-foreground"
          )}
        >
          {item.title}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          {item.description}
        </p>
      </div>

      {/* Action Button */}
      <Button
        variant="ghost"
        size="sm"
        className="shrink-0 text-xs h-7 opacity-0 group-hover:opacity-100 transition-opacity"
        tabIndex={-1}
      >
        {item.linkText}
        {item.isExternal ? (
          <ExternalLink className="ml-1 h-3 w-3" />
        ) : (
          <ChevronRight className="ml-1 h-3 w-3" />
        )}
      </Button>
    </div>
  );

  if (item.isExternal) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        className="block"
      >
        {content}
      </a>
    );
  }

  return (
    <Link href={item.href} className="block">
      {content}
    </Link>
  );
}
