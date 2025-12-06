/**
 * Onboarding Step 4: Recovery Key Display
 * User's ONLY chance to save their recovery key
 */

"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { downloadRecoveryKey } from "@/lib/crypto/utils";
import { clearAllOnboardingData } from "@/lib/onboarding/storage";
import { lockVault, getVaultSalt } from "@/lib/vault/session";
import { toast } from "sonner";
import {
  Copy,
  Download,
  AlertTriangle,
  Loader2,
  Check,
} from "lucide-react";
import { generateOrgVaultKey } from "@/lib/organizations/crypto";
import { generateProjectVaultKey } from "@/lib/projects/crypto";
import { createId } from "@paralleldrive/cuid2";

export default function RecoveryKeyPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    const key = sessionStorage.getItem("onboarding-recovery-key");
    if (!key) {
      toast.error("Recovery key not found. Please set up your master password again.");
      router.push("/onboarding/master-password");
      return;
    }
    setRecoveryKey(key);
  }, [router]);

  const handleCopy = async () => {
    if (!recoveryKey) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(recoveryKey);
        toast.success("Recovery key copied to clipboard");
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        return;
      }
      const textArea = document.createElement("textarea");
      textArea.value = recoveryKey;
      textArea.style.position = "fixed";
      textArea.style.left = "-999999px";
      document.body.appendChild(textArea);
      textArea.select();
      const successful = document.execCommand("copy");
      document.body.removeChild(textArea);
      if (successful) {
        toast.success("Recovery key copied to clipboard");
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (error) {
      console.error("Clipboard copy failed:", error);
      toast.error("Failed to copy. Please copy manually.");
    }
  };

  const handleDownload = () => {
    if (!recoveryKey) return;
    downloadRecoveryKey(recoveryKey);
    toast.success("Recovery key downloaded");
    setDownloaded(true);
  };

  const handleComplete = async () => {
    if (!confirmed) {
      toast.error("Please confirm that you have saved your recovery key");
      return;
    }
    if (!session?.user?.id) {
      toast.error("User session not found");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/onboarding/complete", { method: "POST" });
      if (!response.ok) throw new Error("Failed to complete onboarding");

      const personalVaultKey = sessionStorage.getItem("keyvault-vault-key");
      if (!personalVaultKey) throw new Error("Personal vault key not found");

      const { orgVaultKey, wrappedOrgVaultKey, wrappedOrgVaultKeyIV } =
        await generateOrgVaultKey(personalVaultKey, session.user.id);

      const kdfSalt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));

      const createOrgResponse = await fetch("/api/organizations/create-default", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wrappedOrgVaultKey, wrappedOrgVaultKeyIV, kdfSalt }),
      });

      if (!createOrgResponse.ok) throw new Error("Failed to create default organization");

      const orgData = await createOrgResponse.json();

      if (orgData.organization?.id) {
        sessionStorage.setItem(`keyvault-org-vault-key-${orgData.organization.id}`, orgVaultKey);

        try {
          const projectId = createId();
          const { wrappedProjectVaultKey, wrappedProjectVaultKeyIV } =
            await generateProjectVaultKey(personalVaultKey, session.user.id, projectId);

          const createProjectResponse = await fetch("/api/projects", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: projectId,
              organizationId: orgData.organization.id,
              name: "My First Project",
              description: "Your default project to get started",
              environments: [{ name: "Development", color: "#3b82f6" }],
              wrappedProjectVaultKey,
              wrappedProjectVaultKeyIV,
              kdfSalt: getVaultSalt(),
            }),
          });

          if (createProjectResponse.ok) {
            toast.success('Default project "My First Project" created!');
          }
        } catch (projectError) {
          console.error("Error creating default project:", projectError);
        }
      }

      sessionStorage.removeItem("onboarding-recovery-key");
      clearAllOnboardingData(session.user.id);
      lockVault();
      toast.success("Setup complete! Please unlock your vault to continue.");
      router.push("/unlock?redirectTo=/dashboard");
    } catch (error) {
      console.error("Complete onboarding error:", error);
      toast.error("Failed to complete setup. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (!recoveryKey) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <div>
        <h1 className="text-4xl md:text-5xl font-serif font-semibold leading-tight tracking-tight">
          Recovery Key
        </h1>
        <p className="mt-2 text-muted-foreground">
          This is your ONLY chance to save this key. Store it somewhere safe.
        </p>
      </div>

      {/* Warning */}
      <div className="rounded-xl bg-destructive/10 border border-destructive/20 p-4">
        <div className="flex gap-3">
          <AlertTriangle className="h-5 w-5 text-destructive shrink-0" />
          <div>
            <p className="font-medium text-destructive text-sm">Critical</p>
            <p className="text-sm text-destructive/80 mt-1">
              If you forget your master password AND lose this recovery key, your vault cannot be recovered. We cannot help you.
            </p>
          </div>
        </div>
      </div>

      {/* Recovery Key */}
      <div className="rounded-xl bg-muted/50 border border-border p-5">
        <p className="text-xs text-muted-foreground mb-3 uppercase tracking-wider font-medium">
          Your Recovery Key
        </p>
        <p className="text-base md:text-lg font-mono font-semibold break-all select-all tracking-wider leading-relaxed">
          {recoveryKey}
        </p>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-3">
        <Button
          variant="outline"
          onClick={handleCopy}
          className={`rounded-xl py-5 transition-all ${
            copied ? "border-green-500 bg-green-500/10 text-green-600" : ""
          }`}
        >
          {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
          {copied ? "Copied!" : "Copy"}
        </Button>
        <Button
          variant="outline"
          onClick={handleDownload}
          className={`rounded-xl py-5 transition-all ${
            downloaded ? "border-green-500 bg-green-500/10 text-green-600" : ""
          }`}
        >
          {downloaded ? <Check className="mr-2 h-4 w-4" /> : <Download className="mr-2 h-4 w-4" />}
          {downloaded ? "Downloaded!" : "Download"}
        </Button>
      </div>

      {/* Confirmation */}
      <div className="flex items-start gap-3">
        <Checkbox
          id="confirmed"
          checked={confirmed}
          onCheckedChange={(checked) => setConfirmed(checked === true)}
          className="mt-0.5"
        />
        <label htmlFor="confirmed" className="text-sm leading-relaxed cursor-pointer select-none">
          I have saved my recovery key in a secure location and understand that I cannot recover my vault without it
        </label>
      </div>

      {/* Complete button */}
      <Button
        onClick={handleComplete}
        disabled={!confirmed || loading}
        className="w-full rounded-2xl py-6 font-medium text-base shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
      >
        {loading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Completing setup...
          </>
        ) : (
          "Complete Setup"
        )}
      </Button>
    </div>
  );
}
