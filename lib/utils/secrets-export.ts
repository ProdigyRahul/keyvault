/**
 * Secrets Export Utilities
 * Exports decrypted secrets to .txt file in .env format (KEY=value)
 */

import { decryptSecret, type SecretMetadata } from "@/lib/secrets/crypto";

interface Secret {
  id: string;
  key: string;
  encryptedValue: string;
  encryptedValueIV: string;
}

interface ExportSecretsParams {
  secrets: Secret[];
  projectVaultKey: string;
  metadata: Omit<SecretMetadata, "secretId">;
  projectName: string;
  environmentName: string;
}

function secretsToEnvFormat(
  decryptedSecrets: Array<{ key: string; value: string }>
): string {
  return decryptedSecrets
    .map(({ key, value }) => {
      const needsQuotes =
        value.includes(" ") ||
        value.includes("#") ||
        value.includes("=") ||
        value.includes("'") ||
        value.includes('"') ||
        value.includes("$") ||
        value.includes("`") ||
        value.includes("\\") ||
        value.startsWith(" ") ||
        value.endsWith(" ");

      if (needsQuotes) {
        const escapedValue = value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
        return `${key}="${escapedValue}"`;
      }

      return `${key}=${value}`;
    })
    .join("\n");
}

function downloadFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}

function generateFilename(projectName: string, environmentName: string): string {
  const sanitize = (name: string) =>
    name.replace(/[^a-z0-9]/gi, "-").toLowerCase();

  const timestamp = new Date().toISOString().split("T")[0];
  return `${sanitize(projectName)}-${sanitize(environmentName)}-${timestamp}.txt`;
}

export async function exportSecretsToEnv({
  secrets,
  projectVaultKey,
  metadata,
  projectName,
  environmentName,
}: ExportSecretsParams): Promise<void> {
  const decryptedSecrets: Array<{ key: string; value: string }> = [];

  for (const secret of secrets) {
    const plaintext = await decryptSecret(
      secret.encryptedValue,
      secret.encryptedValueIV,
      projectVaultKey,
      {
        ...metadata,
        secretId: secret.id,
      }
    );

    decryptedSecrets.push({
      key: secret.key,
      value: plaintext,
    });
  }

  const envContent = secretsToEnvFormat(decryptedSecrets);
  const filename = generateFilename(projectName, environmentName);

  downloadFile(envContent, filename);
}
