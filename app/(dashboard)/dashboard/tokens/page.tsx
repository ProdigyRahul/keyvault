"use client";

import { useState } from "react";
import { Plus, Key, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { useTokens } from "@/hooks/use-tokens";
import { TokenList } from "@/components/tokens/token-list";
import { CreateTokenDialog } from "@/components/tokens/create-token-dialog";
import { NewTokenModal } from "@/components/tokens/new-token-modal";

export default function AccessTokensPage() {
  const { tokens, usage, isLoading, error, revokeToken, isRevoking, rotateTokenAsync, isRotating, restoreToken, isRestoring } = useTokens();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTokenData, setNewTokenData] = useState<{
    token: string;
    name: string;
  } | null>(null);

  const handleCreateSuccess = (data: { token: string; name: string }) => {
    setNewTokenData(data);
  };

  const handleNewTokenClose = (open: boolean) => {
    if (!open) {
      setNewTokenData(null);
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
        <Alert variant="destructive">
          <AlertDescription>Failed to load access tokens.</AlertDescription>
        </Alert>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Try Again
        </Button>
      </div>
    );
  }

  const currentCount = usage?.currentCount || 0;
  const maxTokens = usage?.maxTokens || 0;
  const isAtLimit = currentCount >= maxTokens;

  return (
    <div className="flex flex-1 flex-col gap-8 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold">Access Tokens</h1>
          <p className="text-muted-foreground text-sm">
            Create and manage access tokens for CLI and programmatic access
          </p>
        </div>

        {/* Action bar with usage and create button */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Tokens:</span>
            <Badge variant={isAtLimit ? "destructive" : "secondary"}>
              {currentCount} / {maxTokens}
            </Badge>
          </div>

          <Button
            onClick={() => setIsCreateOpen(true)}
            disabled={isAtLimit}
            className="gap-2"
          >
            <Plus className="h-4 w-4" />
            Create Token
          </Button>
        </div>
      </div>

      {/* Token List or Empty State */}
      {tokens.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center border rounded-lg bg-muted/30">
          <div className="rounded-full bg-muted p-3 mb-4">
            <Key className="h-6 w-6 text-muted-foreground" />
          </div>
          <h3 className="font-semibold text-lg mb-1">No access tokens</h3>
          <p className="text-sm text-muted-foreground max-w-sm mb-4">
            Create your first access token to authenticate with the CLI or API.
          </p>
          <Button
            onClick={() => setIsCreateOpen(true)}
            disabled={isAtLimit}
            variant="outline"
            className="gap-2"
          >
            <Plus className="h-4 w-4" />
            Create Token
          </Button>
        </div>
      ) : (
        <TokenList
          tokens={tokens}
          onRevoke={revokeToken}
          onRotate={async (tokenId: string) => {
            try {
              const result = await rotateTokenAsync({ tokenId, reason: "user_requested" });
              setNewTokenData({ token: result.token, name: result.tokenData.name });
            } catch {
              // Error is already handled by the hook with toast
            }
          }}
          onRestore={restoreToken}
          isRevoking={isRevoking}
          isRotating={isRotating}
          isRestoring={isRestoring}
        />
      )}

      {/* Create Token Dialog */}
      <CreateTokenDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onSuccess={handleCreateSuccess}
        usage={usage ? {
          currentCount: usage.currentCount,
          maxTokens: usage.maxTokens,
          planName: usage.planName,
        } : null}
      />

      {/* New Token Modal (shown once after creation) */}
      <NewTokenModal
        open={!!newTokenData}
        onOpenChange={handleNewTokenClose}
        tokenData={newTokenData}
      />
    </div>
  );
}
