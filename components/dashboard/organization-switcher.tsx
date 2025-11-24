"use client";

import * as React from "react";
import { Building2, ChevronsUpDown, Plus, Settings, Crown } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useState, useEffect } from "react";
import { CreateOrganizationModal } from "@/components/organizations/create-organization-modal";
import { OrganizationSettingsModal } from "@/components/organizations/organization-settings-modal";
import { useOrganization } from "@/contexts/organization-context";
import { useRouter } from "next/navigation";

interface OrgLimits {
  current: number;
  max: number;
}

export function OrganizationSwitcher() {
  const { isMobile } = useSidebar();
  const router = useRouter();
  const {
    currentOrganization,
    organizations,
    isLoading,
    switchOrganization,
  } = useOrganization();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [orgLimits, setOrgLimits] = useState<OrgLimits | null>(null);

  // Fetch org limits from usage API
  useEffect(() => {
    async function fetchLimits() {
      try {
        const res = await fetch("/api/billing/usage");
        if (res.ok) {
          const data = await res.json();
          setOrgLimits(data.usage?.organizations || null);
        }
      } catch (error) {
        console.error("Failed to fetch org limits:", error);
      }
    }
    fetchLimits();
  }, [organizations.length]); // Refetch when org count changes

  const canCreateOrg = orgLimits ? orgLimits.current < orgLimits.max : true;
  const isAtOrgLimit = orgLimits ? orgLimits.current >= orgLimits.max : false;

  if (isLoading) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton size="lg" className="animate-pulse">
            <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-muted">
              <Building2 className="size-4" />
            </div>
            <div className="h-4 w-32 rounded bg-muted" />
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size="lg"
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              >
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <Building2 className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">
                    {currentOrganization?.name || "Select Organization"}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {currentOrganization?.projectCount || 0} projects
                  </span>
                </div>
                <ChevronsUpDown className="ml-auto size-4" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg"
              align="start"
              side={isMobile ? "bottom" : "right"}
              sideOffset={4}
            >
              <DropdownMenuLabel className="text-xs text-muted-foreground">
                Organizations
              </DropdownMenuLabel>
              {organizations.map((org) => (
                <DropdownMenuItem
                  key={org.id}
                  onClick={() => switchOrganization(org.id)}
                  className="gap-2 p-2"
                >
                  <div className="flex size-6 items-center justify-center rounded-sm border">
                    <Building2 className="size-4 shrink-0" />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-medium">{org.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {org.projectCount} projects · {org.memberCount} members
                    </span>
                  </div>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              {canCreateOrg ? (
                <DropdownMenuItem
                  onClick={() => setShowCreateModal(true)}
                  className="gap-2 p-2"
                >
                  <div className="flex size-6 items-center justify-center rounded-md border border-dashed">
                    <Plus className="size-4" />
                  </div>
                  <div className="font-medium text-muted-foreground">
                    Create organization
                  </div>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  onClick={() => router.push("/dashboard/billing")}
                  className="gap-2 p-2"
                >
                  <div className="flex size-6 items-center justify-center rounded-md border border-dashed bg-amber-500/10">
                    <Crown className="size-4 text-amber-500" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-medium text-amber-600 dark:text-amber-400">
                      Upgrade to create more
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {orgLimits?.current}/{orgLimits?.max} organizations used
                    </span>
                  </div>
                </DropdownMenuItem>
              )}
              {currentOrganization && (
                <DropdownMenuItem
                  onClick={() => setShowSettingsModal(true)}
                  className="gap-2 p-2"
                >
                  <div className="flex size-6 items-center justify-center rounded-md border">
                    <Settings className="size-4" />
                  </div>
                  <div className="font-medium text-muted-foreground">
                    Organization settings
                  </div>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <CreateOrganizationModal
        open={showCreateModal}
        onOpenChange={setShowCreateModal}
      />

      <OrganizationSettingsModal
        open={showSettingsModal}
        onOpenChange={setShowSettingsModal}
        organization={currentOrganization}
      />
    </>
  );
}
