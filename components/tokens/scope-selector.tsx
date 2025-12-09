"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

interface Organization {
  id: string;
  name: string;
  role?: string;
  ownerId?: string;
  projectCount?: number;
  memberCount?: number;
  createdAt?: string;
}

interface Environment {
  id: string;
  name: string;
  color?: string;
}

interface Project {
  id: string;
  name: string;
  organizationId: string;
  description?: string | null;
  isArchived?: boolean;
  archivedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  environments?: Environment[];
  _count?: {
    secrets?: number;
    environments?: number;
  };
}

interface ScopeSelectorProps {
  scopeType: "ORGANIZATION" | "PROJECT" | "ENVIRONMENT";
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
}

export function ScopeSelector({
  scopeType,
  value,
  onChange,
  disabled = false,
}: ScopeSelectorProps) {
  const [selectedOrgId, setSelectedOrgId] = React.useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = React.useState<string | null>(null);

  // Fetch organizations
  const {
    data: orgsData,
    isLoading: orgsLoading,
    error: orgsError,
  } = useQuery<{ organizations: Organization[] }>({
    queryKey: ["organizations"],
    queryFn: async () => {
      const res = await fetch("/api/organizations");
      if (!res.ok) throw new Error("Failed to fetch organizations");
      return res.json();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  // Fetch projects when organization is selected (for PROJECT and ENVIRONMENT scope types)
  const {
    data: projectsData,
    isLoading: projectsLoading,
    error: projectsError,
  } = useQuery<{ projects: Project[] }>({
    queryKey: ["projects", selectedOrgId],
    queryFn: async () => {
      if (!selectedOrgId) return { projects: [] };
      const res = await fetch(`/api/projects?organizationId=${selectedOrgId}`);
      if (!res.ok) throw new Error("Failed to fetch projects");
      return res.json();
    },
    enabled: !!selectedOrgId && (scopeType === "PROJECT" || scopeType === "ENVIRONMENT"),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const organizations = orgsData?.organizations || [];
  const projects = (projectsData?.projects || []).filter(p => !p.isArchived);

  // Get environments from selected project (for ENVIRONMENT scope type)
  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const environments = selectedProject?.environments || [];

  // Reset selections when scopeType changes
  React.useEffect(() => {
    setSelectedOrgId(null);
    setSelectedProjectId(null);
    onChange(null);
  }, [scopeType, onChange]);

  // Handle organization selection
  const handleOrgChange = (orgId: string) => {
    setSelectedOrgId(orgId);
    setSelectedProjectId(null);

    if (scopeType === "ORGANIZATION") {
      onChange(orgId);
    } else {
      // Reset value for PROJECT and ENVIRONMENT since we need further selection
      onChange(null);
    }
  };

  // Handle project selection
  const handleProjectChange = (projectId: string) => {
    setSelectedProjectId(projectId);

    if (scopeType === "PROJECT") {
      onChange(projectId);
    } else if (scopeType === "ENVIRONMENT") {
      // Reset value since we need to select an environment
      onChange(null);
    }
  };

  // Handle environment selection
  const handleEnvironmentChange = (envId: string) => {
    onChange(envId);
  };

  // Sync value with internal state when value changes externally
  React.useEffect(() => {
    if (value === null) {
      setSelectedOrgId(null);
      setSelectedProjectId(null);
    }
  }, [value]);

  return (
    <div className="flex flex-col gap-2">
      {/* Organization Selector - Always shown */}
      <div className="space-y-1.5">
        <Label htmlFor="organization-select">Organization</Label>
        {orgsLoading ? (
          <Skeleton className="h-9 w-full" />
        ) : orgsError ? (
          <div className="text-sm text-destructive">Failed to load organizations</div>
        ) : (
          <Select
            value={selectedOrgId || undefined}
            onValueChange={handleOrgChange}
            disabled={disabled || organizations.length === 0}
          >
            <SelectTrigger id="organization-select" className="w-full">
              <SelectValue placeholder="Select organization" />
            </SelectTrigger>
            <SelectContent>
              {organizations.map((org) => (
                <SelectItem key={org.id} value={org.id}>
                  {org.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Project Selector - Shown for PROJECT and ENVIRONMENT scope types */}
      {(scopeType === "PROJECT" || scopeType === "ENVIRONMENT") && (
        <div className="space-y-1.5">
          <Label htmlFor="project-select">Project</Label>
          {!selectedOrgId ? (
            <Select disabled>
              <SelectTrigger id="project-select" className="w-full">
                <SelectValue placeholder="Select organization first" />
              </SelectTrigger>
            </Select>
          ) : projectsLoading ? (
            <Skeleton className="h-9 w-full" />
          ) : projectsError ? (
            <div className="text-sm text-destructive">Failed to load projects</div>
          ) : (
            <Select
              value={selectedProjectId || undefined}
              onValueChange={handleProjectChange}
              disabled={disabled || projects.length === 0}
            >
              <SelectTrigger id="project-select" className="w-full">
                <SelectValue placeholder="Select project" />
              </SelectTrigger>
              <SelectContent>
                {projects.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      )}

      {/* Environment Selector - Shown only for ENVIRONMENT scope type */}
      {scopeType === "ENVIRONMENT" && (
        <div className="space-y-1.5">
          <Label htmlFor="environment-select">Environment</Label>
          {!selectedProjectId ? (
            <Select disabled>
              <SelectTrigger id="environment-select" className="w-full">
                <SelectValue placeholder="Select project first" />
              </SelectTrigger>
            </Select>
          ) : environments.length === 0 ? (
            <div className="text-sm text-muted-foreground">
              No environments available
            </div>
          ) : (
            <Select
              value={value || undefined}
              onValueChange={handleEnvironmentChange}
              disabled={disabled}
            >
              <SelectTrigger id="environment-select" className="w-full">
                <SelectValue placeholder="Select environment" />
              </SelectTrigger>
              <SelectContent>
                {environments.map((env) => (
                  <SelectItem key={env.id} value={env.id}>
                    <span className="flex items-center gap-2">
                      {env.color && (
                        <span
                          className="inline-block size-2 rounded-full"
                          style={{ backgroundColor: env.color }}
                        />
                      )}
                      {env.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      )}
    </div>
  );
}
