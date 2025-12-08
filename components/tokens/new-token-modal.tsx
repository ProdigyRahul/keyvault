"use client";

import { useState, useEffect } from "react";
import { Copy, Check, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface NewTokenModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tokenData: {
    token: string;
    name: string;
  } | null;
}

export function NewTokenModal({
  open,
  onOpenChange,
  tokenData,
}: NewTokenModalProps) {
  const [hasCopied, setHasCopied] = useState(false);
  const [showCopiedFeedback, setShowCopiedFeedback] = useState(false);
  const [attemptedClose, setAttemptedClose] = useState(false);

  // Reset state when modal opens or closes
  useEffect(() => {
    if (!open) {
      // Batch state updates to avoid cascading renders
      setTimeout(() => {
        setHasCopied(false);
        setShowCopiedFeedback(false);
        setAttemptedClose(false);
      }, 0);
    }
  }, [open]);

  const handleCopy = async () => {
    if (!tokenData?.token) return;

    try {
      await navigator.clipboard.writeText(tokenData.token);
      setHasCopied(true);
      setShowCopiedFeedback(true);
      toast.success("Token copied to clipboard");

      // Hide "Copied!" feedback after 2 seconds
      setTimeout(() => {
        setShowCopiedFeedback(false);
      }, 2000);
    } catch (error) {
      toast.error("Failed to copy token to clipboard");
      console.error("Failed to copy:", error);
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && !hasCopied) {
      // User is trying to close without copying
      setAttemptedClose(true);
      return;
    }

    // Allow close if copied or opening
    onOpenChange(newOpen);
  };

  const handleConfirmClose = () => {
    if (!hasCopied) {
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[600px]" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Token Created Successfully</DialogTitle>
          <DialogDescription>
            Copy this token now. You won&apos;t be able to see it again.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Warning Alert */}
          <Alert>
            <AlertTriangle className="size-4 text-amber-500" />
            <AlertDescription>
              This token will only be shown once. Copy it now and store it
              securely!
            </AlertDescription>
          </Alert>

          {/* Token Display */}
          {tokenData && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Token: {tokenData.name}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopy}
                  className="gap-2"
                >
                  {showCopiedFeedback ? (
                    <>
                      <Check className="size-4 text-green-500" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="size-4" />
                      Copy
                    </>
                  )}
                </Button>
              </div>
              <div className="bg-muted rounded-md border p-4">
                <code className="text-sm font-mono break-all">
                  {tokenData.token}
                </code>
              </div>
            </div>
          )}

          {/* Warning if user tried to close without copying */}
          {attemptedClose && !hasCopied && (
            <Alert variant="destructive">
              <AlertTriangle className="size-4" />
              <AlertDescription>
                Please copy the token before closing. You won&apos;t be able to
                see it again!
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            onClick={handleConfirmClose}
            disabled={!hasCopied}
            className="w-full sm:w-auto"
          >
            I&apos;ve saved this token
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
