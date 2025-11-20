/**
 * .env File Parser
 * Parses .env file contents into key-value pairs with validation
 *
 * Supports:
 * - Standard KEY=VALUE format
 * - Comments (lines starting with #)
 * - Empty lines (ignored)
 * - Quoted values (single or double quotes)
 * - Key validation (A-Z0-9_, must start with letter)
 */

export interface ParsedSecret {
  key: string;
  value: string;
  isValid: boolean;
  error?: string;
}

/**
 * Parse .env file contents into key-value pairs
 * Ignores comments, empty lines, and validates key format
 *
 * @param content - Raw .env file contents
 * @returns Array of parsed secrets with validation status
 *
 * @example
 * ```typescript
 * const content = `
 * # Database
 * DATABASE_URL=postgresql://localhost:5432/db
 * API_KEY=sk_test_12345
 * `;
 * const parsed = parseEnvFile(content);
 * // [
 * //   { key: "DATABASE_URL", value: "postgresql://localhost:5432/db", isValid: true },
 * //   { key: "API_KEY", value: "sk_test_12345", isValid: true }
 * // ]
 * ```
 */
export function parseEnvFile(content: string): ParsedSecret[] {
  const lines = content.split("\n");
  const secrets: ParsedSecret[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Ignore empty lines
    if (!line) continue;

    // Ignore comments
    if (line.startsWith("#")) continue;

    // Parse KEY=VALUE format
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);

    if (!match) {
      // Invalid format - skip
      continue;
    }

    const [, rawKey, rawValue] = match;

    // Keep original case
    const key = rawKey;

    // Strip inline comments from unquoted values
    // Standard dotenv behavior: treat ' #' or '\t#' as comment delimiter
    let valueBeforeQuoteProcessing = rawValue.trim();

    // Check if value is quoted (starts with ' or ")
    const isQuoted =
      (valueBeforeQuoteProcessing.startsWith('"') && valueBeforeQuoteProcessing.includes('"', 1)) ||
      (valueBeforeQuoteProcessing.startsWith("'") && valueBeforeQuoteProcessing.includes("'", 1));

    // For unquoted values, strip inline comments
    if (!isQuoted) {
      // Find ' #' or '\t#' pattern (# preceded by whitespace)
      const spaceHashIndex = valueBeforeQuoteProcessing.indexOf(' #');
      const tabHashIndex = valueBeforeQuoteProcessing.indexOf('\t#');

      let commentStartIndex = -1;
      if (spaceHashIndex !== -1 && tabHashIndex !== -1) {
        // Both found, use the earlier one
        commentStartIndex = Math.min(spaceHashIndex, tabHashIndex);
      } else if (spaceHashIndex !== -1) {
        commentStartIndex = spaceHashIndex;
      } else if (tabHashIndex !== -1) {
        commentStartIndex = tabHashIndex;
      }

      if (commentStartIndex !== -1) {
        // Strip the comment and trailing whitespace
        valueBeforeQuoteProcessing = valueBeforeQuoteProcessing.slice(0, commentStartIndex).trimEnd();
      }
    }

    // Remove surrounding quotes from value if present
    let value = valueBeforeQuoteProcessing;
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    // Validate key format
    const keyValidation = validateSecretKey(key);

    // Validate value format
    const valueValidation = validateSecretValue(value);

    const isValid = keyValidation.isValid && valueValidation.isValid;
    const error = keyValidation.error || valueValidation.error;

    secrets.push({
      key,
      value,
      isValid,
      error,
    });
  }

  return secrets;
}

/**
 * Validate secret key format
 *
 * Rules:
 * - Must start with a letter (A-Z or a-z)
 * - Can only contain letters (A-Z, a-z), numbers (0-9), and underscore
 * - Length: 1-50 characters
 *
 * @param key - Secret key to validate
 * @returns Validation result with error message if invalid
 */
export function validateSecretKey(key: string): {
  isValid: boolean;
  error?: string;
} {
  // Must start with letter
  if (!/^[A-Za-z]/.test(key)) {
    return { isValid: false, error: "Key must start with a letter" };
  }

  // Only letters, numbers, underscore
  if (!/^[A-Za-z0-9_]+$/.test(key)) {
    return {
      isValid: false,
      error: "Key can only contain letters, numbers, and underscore",
    };
  }

  // Length 1-50
  if (key.length < 1 || key.length > 50) {
    return { isValid: false, error: "Key must be 1-50 characters" };
  }

  return { isValid: true };
}

/**
 * Validate secret value
 *
 * Rules:
 * - Max 10KB (10,240 bytes) when encoded as UTF-8
 * - No multiline values (no \n or \r)
 *
 * @param value - Secret value to validate
 * @returns Validation result with error message if invalid
 */
export function validateSecretValue(value: string): {
  isValid: boolean;
  error?: string;
} {
  // Max 10KB (10,240 bytes)
  const bytes = new TextEncoder().encode(value).length;
  if (bytes > 10240) {
    return { isValid: false, error: "Value must be under 10KB" };
  }

  // No multiline (no \n or \r)
  if (/[\n\r]/.test(value)) {
    return { isValid: false, error: "Multiline values are not supported" };
  }

  return { isValid: true };
}
