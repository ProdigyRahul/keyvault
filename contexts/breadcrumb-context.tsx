"use client";

import { createContext, useContext, useState, ReactNode } from "react";

interface BreadcrumbContextType {
  setBreadcrumb: (pathSegment: string, label: string) => void;
  getBreadcrumb: (pathSegment: string) => string | undefined;
  clearBreadcrumbs: () => void;
}

const BreadcrumbContext = createContext<BreadcrumbContextType | undefined>(
  undefined
);

export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [breadcrumbs, setBreadcrumbs] = useState<Record<string, string>>({});

  const setBreadcrumb = (pathSegment: string, label: string) => {
    setBreadcrumbs((prev) => ({
      ...prev,
      [pathSegment]: label,
    }));
  };

  const getBreadcrumb = (pathSegment: string): string | undefined => {
    return breadcrumbs[pathSegment];
  };

  const clearBreadcrumbs = () => {
    setBreadcrumbs({});
  };

  return (
    <BreadcrumbContext.Provider
      value={{
        setBreadcrumb,
        getBreadcrumb,
        clearBreadcrumbs,
      }}
    >
      {children}
    </BreadcrumbContext.Provider>
  );
}

export function useBreadcrumb() {
  const context = useContext(BreadcrumbContext);
  if (context === undefined) {
    throw new Error(
      "useBreadcrumb must be used within a BreadcrumbProvider"
    );
  }
  return context;
}
