"use client";

import { formatDistanceToNow } from "date-fns";
import { Folder, MoreVertical, Archive, Trash2, Users } from "lucide-react";
import Link from "next/link";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useBreadcrumb } from "@/contexts/breadcrumb-context";

interface Environment {
  id: string;
  name: string;
  color: string;
}

interface Project {
  id: string;
  name: string;
  description: string | null;
  organizationId: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  environments: Environment[];
  _count?: {
    secrets: number;
  };
}

interface ProjectCardProps {
  project: Project;
  onArchive?: (projectId: string) => void;
  onDelete?: (projectId: string) => void;
  onRestore?: (projectId: string) => void;
}

export function ProjectCard({
  project,
  onArchive,
  onDelete,
  onRestore,
}: ProjectCardProps) {
  const { setBreadcrumb } = useBreadcrumb();
  const secretCount = project._count?.secrets || 0;
  const environmentCount = project.environments.length;

  return (
    <Card className="group relative transition-all hover:shadow-md">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <Link
            href={`/dashboard/projects/${project.id}`}
            className="flex-1 space-y-1"
            onClick={() => setBreadcrumb(project.id, project.name)}
          >
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10">
                <Folder className="h-4 w-4 text-primary" />
              </div>
              <CardTitle className="text-lg hover:text-primary transition-colors">
                {project.name}
              </CardTitle>
            </div>
            {project.description && (
              <CardDescription className="line-clamp-2">
                {project.description}
              </CardDescription>
            )}
          </Link>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <MoreVertical className="h-4 w-4" />
                <span className="sr-only">Open menu</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {project.isArchived ? (
                <>
                  <DropdownMenuItem onClick={() => onRestore?.(project.id)}>
                    Restore project
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => onDelete?.(project.id)}
                    className="text-destructive focus:text-destructive"
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete forever
                  </DropdownMenuItem>
                </>
              ) : (
                <>
                  <DropdownMenuItem asChild>
                    <Link href={`/dashboard/projects/${project.id}/settings?tab=members`}>
                      <Users className="mr-2 h-4 w-4" />
                      Manage access
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => onArchive?.(project.id)}>
                    <Archive className="mr-2 h-4 w-4" />
                    Archive project
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Environments */}
        <div className="flex flex-wrap gap-1.5">
          {project.environments.slice(0, 3).map((env) => (
            <Badge
              key={env.id}
              variant="secondary"
              style={{
                backgroundColor: `${env.color}20`,
                color: env.color,
                borderColor: env.color,
              }}
              className="border"
            >
              {env.name}
            </Badge>
          ))}
          {environmentCount > 3 && (
            <Badge variant="outline">+{environmentCount - 3} more</Badge>
          )}
        </div>

        {/* Stats */}
        <div className="flex items-center justify-between text-sm gap-2">
          <div className="flex items-center gap-4 text-muted-foreground min-w-0">
            <span className="whitespace-nowrap">{secretCount} secrets</span>
            <span className="whitespace-nowrap">{environmentCount} environments</span>
          </div>
          <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0">
            {formatDistanceToNow(new Date(project.updatedAt), { addSuffix: true })}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
