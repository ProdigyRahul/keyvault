"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { TokenRow } from "@/components/tokens/token-row";

interface ApiToken {
  id: string;
  name: string;
  tokenPrefix: string;
  permissions: ("READ" | "WRITE" | "ADMIN")[];
  scopeType: "ALL" | "ORGANIZATION" | "PROJECT" | "ENVIRONMENT";
  scopeId: string | null;
  scopeName: string | null;
  expiresAt: string | null;
  lastUsedAt: string | null;
  lastUsedSource: "CLI" | "API" | "INTEGRATION" | null;
  usageCount: number;
  revokedAt: string | null;
  createdAt: string;
  isExpired: boolean;
  isRevoked: boolean;
}

interface TokenListProps {
  tokens: ApiToken[];
  onRevoke: (tokenId: string) => void;
  onRotate: (tokenId: string) => Promise<void>;
  onRestore: (tokenId: string) => void;
  isRevoking: boolean;
  isRotating: boolean;
  isRestoring: boolean;
}

type PermissionFilter = "all" | "READ" | "WRITE" | "ADMIN";

export function TokenList({
  tokens,
  onRevoke,
  onRotate,
  onRestore,
  isRevoking,
  isRotating,
  isRestoring,
}: TokenListProps) {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [permissionFilter, setPermissionFilter] =
    React.useState<PermissionFilter>("all");

  // Separate tokens into active and revoked
  const { activeTokens, revokedTokens } = React.useMemo(() => {
    const active: ApiToken[] = [];
    const revoked: ApiToken[] = [];

    tokens.forEach((token) => {
      if (token.isRevoked) {
        revoked.push(token);
      } else {
        active.push(token);
      }
    });

    return { activeTokens: active, revokedTokens: revoked };
  }, [tokens]);

  // Filter function for both tabs
  const filterTokens = React.useCallback(
    (tokenList: ApiToken[]) => {
      return tokenList.filter((token) => {
        // Search filter
        const matchesSearch = token.name
          .toLowerCase()
          .includes(searchQuery.toLowerCase());

        // Permission filter
        const matchesPermission =
          permissionFilter === "all" ||
          token.permissions.includes(permissionFilter);

        return matchesSearch && matchesPermission;
      });
    },
    [searchQuery, permissionFilter]
  );

  const filteredActiveTokens = React.useMemo(
    () => filterTokens(activeTokens),
    [filterTokens, activeTokens]
  );

  const filteredRevokedTokens = React.useMemo(
    () => filterTokens(revokedTokens),
    [filterTokens, revokedTokens]
  );

  const renderTokenList = (
    tokenList: ApiToken[],
    isRevokedTab: boolean,
    emptyMessage: string
  ) => {
    if (tokenList.length === 0) {
      return (
        <Card className="p-8">
          <div className="text-center text-muted-foreground">{emptyMessage}</div>
        </Card>
      );
    }

    return (
      <Card className="divide-y p-0">
        {tokenList.map((token) => (
          <TokenRow
            key={token.id}
            token={token}
            onRevoke={() => onRevoke(token.id)}
            onRotate={() => onRotate(token.id)}
            onRestore={() => onRestore(token.id)}
            isRevoking={isRevoking}
            isRotating={isRotating}
            isRestoring={isRestoring}
            showRestoreOption={isRevokedTab}
          />
        ))}
      </Card>
    );
  };

  return (
    <Tabs defaultValue="active" className="space-y-4">
      {/* Tab Header with Filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <TabsList>
          <TabsTrigger value="active" className="gap-2">
            Active
            <Badge variant="secondary" className="h-5 px-1.5 text-xs">
              {activeTokens.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="revoked" className="gap-2">
            Revoked
            <Badge variant="secondary" className="h-5 px-1.5 text-xs">
              {revokedTokens.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* Filters */}
        <div className="flex flex-wrap gap-2">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search tokens..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* Permission Filter */}
          <Select
            value={permissionFilter}
            onValueChange={(value) =>
              setPermissionFilter(value as PermissionFilter)
            }
          >
            <SelectTrigger className="w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Permissions</SelectItem>
              <SelectItem value="READ">READ</SelectItem>
              <SelectItem value="WRITE">WRITE</SelectItem>
              <SelectItem value="ADMIN">ADMIN</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Active Tab Content */}
      <TabsContent value="active" className="space-y-4">
        <div className="text-sm text-muted-foreground">
          Showing {filteredActiveTokens.length} of {activeTokens.length} active
          token{activeTokens.length !== 1 ? "s" : ""}
        </div>
        {renderTokenList(
          filteredActiveTokens,
          false,
          searchQuery || permissionFilter !== "all"
            ? "No active tokens match your filters"
            : "No active tokens"
        )}
      </TabsContent>

      {/* Revoked Tab Content */}
      <TabsContent value="revoked" className="space-y-4">
        <div className="text-sm text-muted-foreground">
          Showing {filteredRevokedTokens.length} of {revokedTokens.length}{" "}
          revoked token{revokedTokens.length !== 1 ? "s" : ""}
          {revokedTokens.length > 0 && (
            <span className="ml-2 text-amber-600 dark:text-amber-400">
              • Revoked tokens are permanently deleted after 30 days
            </span>
          )}
        </div>
        {renderTokenList(
          filteredRevokedTokens,
          true,
          searchQuery || permissionFilter !== "all"
            ? "No revoked tokens match your filters"
            : "No revoked tokens"
        )}
      </TabsContent>
    </Tabs>
  );
}
