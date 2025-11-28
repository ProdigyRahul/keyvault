/**
 * CSV Export Utilities
 * Converts audit logs and other data to CSV format for download
 */

// Type for audit log metadata - JSON object with unknown structure
type AuditLogMetadata = Record<string, unknown> | null;

interface AuditLogExport {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: AuditLogMetadata;
  createdAt: Date | string;
}

// Input type for raw audit logs from API
interface RawAuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  userId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: AuditLogMetadata;
  createdAt: Date | string;
  user?: {
    name: string | null;
    email: string | null;
  } | null;
}

/**
 * Convert audit logs to CSV format
 *
 * @param logs - Array of audit log objects with user data
 * @param organizationName - Name of the organization (for filename context)
 * @returns CSV string
 */
export function auditLogsToCsv(
  logs: AuditLogExport[],
  organizationName?: string
): string {
  if (logs.length === 0) {
    return "No audit logs to export";
  }

  // CSV headers
  const headers = [
    "Timestamp",
    "Action",
    "Entity Type",
    "Entity ID",
    "User Name",
    "User Email",
    "IP Address",
    "User Agent",
    "Metadata",
  ];

  // Convert logs to rows
  const rows = logs.map((log) => {
    const timestamp = new Date(log.createdAt).toISOString();
    const metadata = log.metadata ? JSON.stringify(log.metadata) : "";

    return [
      timestamp,
      log.action || "",
      log.entityType || "",
      log.entityId || "",
      log.userName || "",
      log.userEmail || "",
      log.ipAddress || "",
      log.userAgent || "",
      metadata,
    ];
  });

  // Escape CSV values (handle commas, quotes, newlines)
  const escapeCsvValue = (value: string): string => {
    if (value.includes(",") || value.includes('"') || value.includes("\n")) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  };

  // Build CSV string
  const csvRows = [
    headers.map(escapeCsvValue).join(","),
    ...rows.map((row) => row.map((val) => escapeCsvValue(val)).join(",")),
  ];

  return csvRows.join("\n");
}

/**
 * Trigger browser download of CSV file
 *
 * @param csvContent - CSV string content
 * @param filename - Filename for download (without .csv extension)
 */
export function downloadCsv(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.setAttribute("href", url);
  link.setAttribute("download", `${filename}.csv`);
  link.style.visibility = "hidden";

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Clean up the URL object
  URL.revokeObjectURL(url);
}

/**
 * Export audit logs to CSV and trigger download
 *
 * @param logs - Array of audit log objects
 * @param organizationName - Name of the organization (for filename)
 */
export function exportAuditLogsToCsv(
  logs: RawAuditLog[],
  organizationName: string = "organization"
): void {
  // Transform logs to include user data in flat structure
  const exportLogs: AuditLogExport[] = logs.map((log) => ({
    id: log.id,
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    userId: log.userId,
    userName: log.user?.name || null,
    userEmail: log.user?.email || null,
    ipAddress: log.ipAddress,
    userAgent: log.userAgent,
    metadata: log.metadata,
    createdAt: log.createdAt,
  }));

  const csvContent = auditLogsToCsv(exportLogs, organizationName);
  const timestamp = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
  const sanitizedOrgName = organizationName.replace(/[^a-z0-9]/gi, "-").toLowerCase();
  const filename = `audit-logs-${sanitizedOrgName}-${timestamp}`;

  downloadCsv(csvContent, filename);
}
