"use client";

import { usePathname } from "next/navigation";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { ThemeToggle } from "@/components/theme-toggle";
import { useBreadcrumb } from "@/contexts/breadcrumb-context";
import { InviteNotifications } from "./invite-notifications";

export function DashboardHeader() {
  const pathname = usePathname();
  const { getBreadcrumb } = useBreadcrumb();

  // Helper to detect CUID-like ID segments
  const isCuidLikeSegment = (segment: string): boolean => {
    // CUIDs are typically 25 chars, alphanumeric, lowercase-heavy
    return segment.length > 20 && /^[a-z0-9]+$/i.test(segment);
  };

  // Generate breadcrumb items from pathname
  const generateBreadcrumbs = () => {
    const paths = pathname.split("/").filter(Boolean);
    const breadcrumbs: { label: string; href?: string }[] = [];

    // Always start with Dashboard
    if (paths.length > 0) {
      breadcrumbs.push({ label: "Dashboard", href: "/dashboard" });
    }

    // Add subsequent paths
    let currentPath = "";
    for (let i = 1; i < paths.length; i++) {
      currentPath += `/${paths[i]}`;

      // Check for custom breadcrumb label, otherwise capitalize the path segment
      const customLabel = getBreadcrumb(paths[i]);
      const label = customLabel || (
        isCuidLikeSegment(paths[i])
          ? "Loading..."
          : paths[i].charAt(0).toUpperCase() + paths[i].slice(1)
      );

      // Don't make the last item a link
      if (i === paths.length - 1) {
        breadcrumbs.push({ label });
      } else {
        breadcrumbs.push({ label, href: `/dashboard${currentPath}` });
      }
    }

    return breadcrumbs;
  };

  const breadcrumbs = generateBreadcrumbs();

  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-14">
      <div className="flex w-full items-center justify-between gap-2 px-4">
        <div className="flex items-center gap-2">
          <SidebarTrigger className="-ml-1" />
          <Separator
            orientation="vertical"
            className="mr-2 data-[orientation=vertical]:h-4"
          />
          <Breadcrumb>
            <BreadcrumbList>
              {breadcrumbs.map((crumb, index) => (
                <div key={crumb.label} className="flex items-center gap-2">
                  {index > 0 && <BreadcrumbSeparator className="hidden md:block" />}
                  <BreadcrumbItem className={index === 0 ? "hidden md:block" : ""}>
                    {crumb.href ? (
                      <BreadcrumbLink href={crumb.href}>
                        {crumb.label}
                      </BreadcrumbLink>
                    ) : (
                      <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                    )}
                  </BreadcrumbItem>
                </div>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
        </div>
        <div className="flex items-center gap-2">
          <InviteNotifications />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
