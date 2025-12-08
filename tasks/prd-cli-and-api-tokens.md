# PRD: CLI Tool & API Token System

> **Document Version:** 2.1
> **Created:** December 8, 2025
> **Updated:** December 8, 2025
> **Author:** Engineering Team
> **Status:** Ready for Implementation
> **Revision Notes:** Added rate limiting, audit logging, plan restrictions, error handling, telemetry, housekeeping, documentation outline, and security hardening details.

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Goals](#2-goals)
3. [User Stories](#3-user-stories)
4. [Architecture Overview](#4-architecture-overview)
5. [Functional Requirements](#5-functional-requirements)
6. [Database Schema](#6-database-schema)
7. [API Specifications](#7-api-specifications)
8. [CLI Specifications](#8-cli-specifications)
9. [Frontend UI Specifications](#9-frontend-ui-specifications)
10. [Security Considerations](#10-security-considerations)
11. [Rate Limiting](#11-rate-limiting)
12. [Audit Logging (SOC2)](#12-audit-logging-soc2)
13. [Plan-Based Restrictions](#13-plan-based-restrictions)
14. [Error Handling](#14-error-handling)
15. [Telemetry](#15-telemetry)
16. [Housekeeping & Cron Jobs](#16-housekeeping--cron-jobs)
17. [Documentation](#17-documentation)
18. [Implementation Plan](#18-implementation-plan)
19. [Non-Goals](#19-non-goals)
20. [Success Metrics](#20-success-metrics)
21. [Open Questions](#21-open-questions)

---

## 1. Introduction

### 1.1 Problem Statement

Developers using KeyVault currently must access secrets through the web dashboard. This workflow is inefficient for local development:

1. **Context Switching**: Developers must leave their IDE to copy secrets
2. **Manual .env Management**: No automated way to sync secrets to local .env files
3. **No CI/CD Support**: Cannot automate secret injection in build pipelines (future)

### 1.2 Solution Overview

Build a CLI tool (`@keyvault/cli`) that allows developers to:
- Authenticate via API tokens
- Pull secrets from KeyVault to local `.env` files
- Push local `.env` changes back to KeyVault
- Run commands with secrets injected as environment variables

### 1.3 Zero-Knowledge Architecture Preservation

**Critical Constraint**: KeyVault's core value proposition is zero-knowledge encryption. The CLI must preserve this.

**Approach**: Hybrid model with two authentication methods:

| Method | Use Case | Zero-Knowledge? | Implementation |
|--------|----------|-----------------|----------------|
| **Master Password** | Local development | Yes | Derive vault key locally via PBKDF2, cache encrypted |
| **API Token** | API auth only | N/A | Token only authenticates, doesn't decrypt |

The CLI will:
1. Use API token for authentication (who you are)
2. Require master password for vault unlock (what you can decrypt)
3. Cache the unlocked vault key locally (encrypted with machine-specific key)

---

## 2. Goals

### 2.1 Primary Goals

1. **G1**: Enable developers to pull secrets to local `.env` files in under 5 seconds
2. **G2**: Preserve zero-knowledge architecture - CLI handles decryption client-side
3. **G3**: Provide conflict detection when local and remote secrets diverge
4. **G4**: Support multiple environments per project (dev, staging, prod)
5. **G5**: Create secure, revocable API tokens with granular permissions

### 2.2 Success Criteria

- [ ] CLI published to npm as `@keyvault/cli`
- [ ] Both `keyvault` and `kv` commands work
- [ ] Pull/push secrets with conflict detection
- [ ] Token management UI in dashboard
- [ ] Zero crashes on happy path
- [ ] < 3 second latency for pull operation

---

## 3. User Stories

### 3.1 API Token Management (Web)

```
US-1: As a developer, I want to create an API token so that I can authenticate the CLI
US-2: As a developer, I want to set token permissions (read/write/admin) so that I can limit access
US-3: As a developer, I want to set token expiration so that tokens don't live forever
US-4: As a developer, I want to revoke tokens so that I can respond to security incidents
US-5: As a developer, I want to see when a token was last used so that I can audit usage
US-6: As a developer, I want to scope tokens to specific projects/environments so that I can limit blast radius
```

### 3.2 CLI Authentication

```
US-7: As a developer, I want to run `keyvault login` to authenticate the CLI
US-8: As a developer, I want to unlock my vault with my master password so that I can decrypt secrets
US-9: As a developer, I want my vault session to persist across CLI invocations so that I don't re-enter my password constantly
```

### 3.3 CLI Secret Operations

```
US-10: As a developer, I want to run `keyvault pull` to download secrets to my .env file
US-11: As a developer, I want to run `keyvault push` to upload my .env changes to KeyVault
US-12: As a developer, I want to see conflicts when my local .env differs from remote
US-13: As a developer, I want to choose how to resolve conflicts (overwrite local, overwrite remote, skip)
US-14: As a developer, I want to run `keyvault run <cmd>` to execute commands with secrets injected
US-15: As a developer, I want to run `keyvault diff` to see what's different between local and remote
```

### 3.4 CLI Project Management

```
US-16: As a developer, I want to run `keyvault init` to set up a project configuration
US-17: As a developer, I want to run `keyvault list` to see my projects and environments
US-18: As a developer, I want to switch organizations so that I can manage multiple workspaces
```

---

## 4. Architecture Overview

### 4.1 System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                           KeyVault Web App                          │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────┐  │
│  │  Token Manager  │  │  Secrets API    │  │  Projects API       │  │
│  │  (Settings UI)  │  │  (Encrypted)    │  │  (List/Access)      │  │
│  └────────┬────────┘  └────────┬────────┘  └──────────┬──────────┘  │
│           │                    │                       │            │
│           └────────────────────┼───────────────────────┘            │
│                                │                                     │
│                    ┌───────────▼───────────┐                         │
│                    │  API Auth Middleware  │                         │
│                    │  (Bearer Token Auth)  │                         │
│                    └───────────┬───────────┘                         │
└────────────────────────────────┼────────────────────────────────────┘
                                 │ HTTPS
                                 │
┌────────────────────────────────▼────────────────────────────────────┐
│                         @keyvault/cli                                │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────┐  │
│  │  Auth Module    │  │  Crypto Module  │  │  .env Parser        │  │
│  │  (Token Store)  │  │  (PBKDF2/AES)   │  │  (Read/Write)       │  │
│  └────────┬────────┘  └────────┬────────┘  └──────────┬──────────┘  │
│           │                    │                       │            │
│           └────────────────────┼───────────────────────┘            │
│                                │                                     │
│                    ┌───────────▼───────────┐                         │
│                    │  Local Vault Store    │                         │
│                    │  ~/.keyvault/         │                         │
│                    │  - config.json        │                         │
│                    │  - vault-session      │                         │
│                    └───────────────────────┘                         │
└──────────────────────────────────────────────────────────────────────┘
```

### 4.2 Key Hierarchy (Zero-Knowledge)

```
                    ┌─────────────────────┐
                    │   Master Password   │ (User enters in CLI)
                    └──────────┬──────────┘
                               │ PBKDF2 (600k iterations)
                               ▼
                    ┌─────────────────────┐
                    │         KEK         │ (Key Encryption Key)
                    └──────────┬──────────┘
                               │ AES-GCM unwrap
                               ▼
                    ┌─────────────────────┐
                    │  Personal Vault Key │ (Stored in ~/.keyvault/vault-session, encrypted)
                    └──────────┬──────────┘
                               │ AES-GCM unwrap (per-project)
                               ▼
                    ┌─────────────────────┐
                    │  Project Vault Key  │ (Derived from UserProjectKey)
                    └──────────┬──────────┘
                               │ AES-GCM decrypt
                               ▼
                    ┌─────────────────────┐
                    │   Plaintext Secret  │ (Written to .env file)
                    └─────────────────────┘
```

### 4.3 CLI Data Flow

```
keyvault pull
    │
    ├─1─► Check ~/.keyvault/config.json for API token
    │
    ├─2─► Check ~/.keyvault/vault-session for cached vault key
    │     └─► If expired, prompt for master password
    │
    ├─3─► GET /api/cli/secrets?projectId=X&envId=Y (Bearer token auth)
    │     └─► Response: { secrets: [...encrypted...], userProjectKey: {...} }
    │
    ├─4─► Decrypt userProjectKey with personal vault key (client-side)
    │     └─► AAD: user:{userId}|project:{projectId}
    │
    ├─5─► Decrypt each secret with project vault key (client-side)
    │     └─► AAD: org:{orgId}:project:{projectId}:env:{envId}:secret:{secretId}
    │
    ├─6─► Compare with local .env file (conflict detection)
    │     └─► Prompt user for resolution if conflicts exist
    │
    └─7─► Write plaintext secrets to .env file
```

---

## 5. Functional Requirements

### 5.1 API Token System (Backend)

#### FR-1: Token Model

| Field | Type | Description |
|-------|------|-------------|
| `id` | CUID | Primary key |
| `userId` | FK → User | Token owner |
| `name` | String | User-defined name (e.g., "MacBook Pro CLI") |
| `tokenPrefix` | String(8) | First 8 chars of token for identification (e.g., "kv_abc12") |
| `tokenHash` | String | SHA-256 hash of full token (never store plaintext!) |
| `permissions` | Enum[] | `[READ, WRITE, ADMIN]` |
| `scopeType` | Enum | `ALL`, `ORGANIZATION`, `PROJECT`, `ENVIRONMENT` |
| `scopeId` | String? | ID of scoped resource (null if `ALL`) |
| `expiresAt` | DateTime? | Expiration timestamp (null = never) |
| `lastUsedAt` | DateTime? | Last usage timestamp |
| `lastUsedIp` | String? | Last usage IP address |
| `lastUsedUserAgent` | String? | Last usage User-Agent header |
| `lastUsedSource` | Enum? | Last usage source: `CLI`, `API`, `INTEGRATION` |
| `usageCount` | Int | Number of times used |
| `createdAt` | DateTime | Creation timestamp |
| `revokedAt` | DateTime? | Revocation timestamp (null = active) |

**Token Scope Defaults & Recommendations**:

| Scope | Default? | Recommendation | Security Level |
|-------|----------|----------------|----------------|
| `PROJECT` | ✅ Yes | **Recommended** - Least privilege, scoped to one project | High |
| `ENVIRONMENT` | No | Use when only one env needed (e.g., "prod only" tokens) | Highest |
| `ORGANIZATION` | No | Use only when accessing multiple projects | Medium |
| `ALL` | No | **Not recommended** - Full access to all user resources | Low |

**Hashing Implementation**:

```typescript
// lib/crypto/tokens.ts
import { createHash, timingSafeEqual } from "crypto";

/**
 * Hash token for storage using SHA-256
 * Use Node.js crypto module (not Web Crypto) for server-side
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Constant-time token comparison (prevents timing attacks)
 */
export function verifyTokenHash(token: string, storedHash: string): boolean {
  const inputHash = Buffer.from(hashToken(token), "hex");
  const dbHash = Buffer.from(storedHash, "hex");

  if (inputHash.length !== dbHash.length) {
    return false;
  }

  return timingSafeEqual(inputHash, dbHash);
}
```

#### FR-2: Token Generation

```
Token Format: kv_{random_32_bytes_base64url}
Example: kv_xK9mN2pQ4rS6tU8vW0xY2zA4bC6dE8fG0hI2jK4lM6nO

Storage:
- Client receives: Full token (shown ONCE)
- Server stores: SHA-256(token), token[0:8] as prefix
```

#### FR-3: Token Permissions

| Permission | Can Do |
|------------|--------|
| `READ` | Pull secrets, list projects/environments |
| `WRITE` | Push secrets, create/update secrets |
| `ADMIN` | Manage project members, create environments |

#### FR-4: Token Scoping

| Scope Type | Access |
|------------|--------|
| `ALL` | All resources user has access to |
| `ORGANIZATION` | All projects in specified org |
| `PROJECT` | All environments in specified project |
| `ENVIRONMENT` | Only specified environment |

#### FR-5: Token Expiration Options

```
- 30 minutes
- 1 hour
- 1 day
- 30 days
- 90 days
- 1 year
- Never (not recommended)
```

#### FR-6: Token Authentication Middleware

```typescript
// New middleware: lib/auth/token-auth.ts

import { createHash, timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";
import prisma from "@/lib/db";
import { createAuditLog, AUDIT_ACTIONS } from "@/lib/audit";

interface TokenAuthResult {
  user: User;
  token: ApiToken;
}

interface TokenAuthError {
  error: "token_invalid" | "token_expired" | "token_revoked";
  message: string;
}

/**
 * Authenticate API token from Authorization header
 * Uses constant-time comparison to prevent timing attacks
 */
export async function authenticateToken(
  request: NextRequest
): Promise<TokenAuthResult | TokenAuthError | null> {
  const authHeader = request.headers.get("Authorization");

  // Check for Bearer token format
  if (!authHeader?.startsWith("Bearer kv_")) {
    return null; // No token provided
  }

  const rawToken = authHeader.slice(7); // Remove "Bearer "

  // Validate token format before DB query
  if (!rawToken.startsWith("kv_") || rawToken.length < 20) {
    return { error: "token_invalid", message: "Invalid token format" };
  }

  // Hash the token for lookup
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");

  // Find token by hash (indexed query)
  const apiToken = await prisma.apiToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  // Token not found
  if (!apiToken) {
    // Log failed auth attempt (rate limit these to prevent enumeration)
    await createAuditLog({
      userId: "system",
      action: AUDIT_ACTIONS.TOKEN_FAILED_AUTH,
      metadata: {
        tokenPrefix: rawToken.slice(0, 8),
        reason: "not_found",
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent"),
      },
      source: "api",
    });
    return { error: "token_invalid", message: "Invalid API token" };
  }

  // Check if revoked (soft-deleted)
  if (apiToken.revokedAt) {
    return { error: "token_revoked", message: "This token has been revoked" };
  }

  // Check expiration
  if (apiToken.expiresAt && apiToken.expiresAt < new Date()) {
    return { error: "token_expired", message: "This token has expired" };
  }

  // Extract metadata from request
  const clientIp = getClientIp(request);
  const userAgent = request.headers.get("user-agent") || undefined;
  const source = detectSource(userAgent);

  // Update usage stats (non-blocking for performance)
  prisma.apiToken
    .update({
      where: { id: apiToken.id },
      data: {
        lastUsedAt: new Date(),
        lastUsedIp: clientIp,
        lastUsedUserAgent: userAgent?.slice(0, 500), // Truncate long UAs
        lastUsedSource: source,
        usageCount: { increment: 1 },
      },
    })
    .catch((err) => console.error("Failed to update token usage:", err));

  return { user: apiToken.user, token: apiToken };
}

/**
 * Extract client IP from request headers
 * Handles Vercel, Cloudflare, and standard proxies
 */
function getClientIp(request: NextRequest): string | undefined {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    request.headers.get("cf-connecting-ip") ||
    undefined
  );
}

/**
 * Detect source from User-Agent
 */
function detectSource(userAgent: string | null): "CLI" | "API" | "INTEGRATION" {
  if (!userAgent) return "API";
  if (userAgent.includes("keyvault-cli")) return "CLI";
  if (userAgent.includes("github-actions") || userAgent.includes("gitlab-ci")) {
    return "INTEGRATION";
  }
  return "API";
}
```

**Security Notes**:
- Token hash lookup uses `findUnique` on indexed column (fast, no timing leak)
- Failed auth attempts are logged for security monitoring
- Usage update is non-blocking to avoid latency
- User-Agent truncated to prevent DB bloat attacks
- IP extraction handles common proxy headers

### 5.2 CLI API Endpoints

#### FR-7: GET /api/cli/projects

List projects accessible to the token.

```typescript
// Request
GET /api/cli/projects?organizationId=xxx
Authorization: Bearer kv_xxx

// Response 200
{
  "projects": [
    {
      "id": "clxxx",
      "name": "My Project",
      "organizationId": "clyyy",
      "organizationName": "My Org",
      "environments": [
        { "id": "clzzz", "name": "Development", "color": "#22c55e" },
        { "id": "claaa", "name": "Production", "color": "#ef4444" }
      ]
    }
  ]
}
```

#### FR-8: GET /api/cli/secrets

Fetch encrypted secrets for a project/environment.

```typescript
// Request
GET /api/cli/secrets?projectId=xxx&environmentId=yyy
Authorization: Bearer kv_xxx

// Response 200
{
  "secrets": [
    {
      "id": "clsss",
      "key": "DATABASE_URL",
      "encryptedValue": "base64...",
      "encryptedValueIV": "base64...",
      "updatedAt": "2025-12-08T00:00:00Z"
    }
  ],
  "userProjectKey": {
    "wrappedProjectKey": "base64...",
    "wrappedKeyIV": "base64...",
    "kdfSalt": "base64..."
  },
  "project": {
    "id": "xxx",
    "organizationId": "yyy"
  },
  "environment": {
    "id": "zzz",
    "name": "Development"
  }
}
```

#### FR-9: POST /api/cli/secrets/push

Push secrets to KeyVault (with conflict detection).

```typescript
// Request
POST /api/cli/secrets/push
Authorization: Bearer kv_xxx
Content-Type: application/json

{
  "projectId": "xxx",
  "environmentId": "yyy",
  "secrets": [
    {
      "id": "clsss",          // Existing secret ID (null for new)
      "key": "DATABASE_URL",
      "encryptedValue": "base64...",
      "encryptedValueIV": "base64...",
      "expectedUpdatedAt": "2025-12-08T00:00:00Z"  // For conflict detection
    }
  ]
}

// Response 200
{
  "success": true,
  "created": 2,
  "updated": 3,
  "conflicts": [
    {
      "key": "API_KEY",
      "reason": "Remote was modified since last pull",
      "remoteUpdatedAt": "2025-12-08T01:00:00Z"
    }
  ]
}
```

#### FR-10: GET /api/cli/user

Get current user info (for vault unlock).

```typescript
// Request
GET /api/cli/user
Authorization: Bearer kv_xxx

// Response 200
{
  "id": "cluser",
  "email": "dev@example.com",
  "name": "Developer",
  "wrappedVaultKey": "base64...",
  "wrappedKeyIV": "base64...",
  "kdfSalt": "base64...",
  "kdfIterations": 600000
}
```

### 5.3 CLI Commands

#### FR-11: `keyvault login`

```
$ keyvault login

? Enter your API token: kv_xK9mN2...
✓ Token validated
✓ Logged in as dev@example.com

Token saved to ~/.keyvault/config.json
```

**CLI Login Constraint**: Tokens can **only** be created via the web dashboard. The CLI cannot generate tokens.

**Rationale**:
1. **Security**: Token creation requires authentication via existing session (Better Auth)
2. **Audit**: All token creation flows through the dashboard UI → audit logged
3. **UX**: Scope selection, expiration picker, permission toggles work better in UI
4. **Zero-knowledge**: Master password is never sent to CLI during token creation

**Login Flow**:
```
┌─────────────────────────────────────────────────────────────────┐
│  User creates token in Dashboard                                 │
│  https://keyvault.sh/dashboard/settings/tokens                   │
│  → Copies token (shown once)                                     │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  $ keyvault login                                                │
│  ? Enter your API token: kv_xK9mN2...                           │
│  ✓ Token validated (GET /api/cli/user)                          │
│  ✓ Logged in as dev@example.com                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### FR-12: `keyvault unlock`

```
$ keyvault unlock

? Enter your master password: ********
⠋ Deriving vault key (this may take a moment)...
✓ Vault unlocked

Session expires in 24 hours.
```

#### FR-13: `keyvault init`

```
$ keyvault init

? Select organization: My Company
? Select project: Backend API
? Select default environment: Development

Configuration saved to .keyvault.json

{
  "project": "clxxx",
  "environments": {
    "development": ".env",
    "staging": ".env.staging",
    "production": ".env.production"
  }
}
```

#### FR-14: `keyvault pull`

```
$ keyvault pull

Pulling secrets for Backend API (Development)...
✓ Fetched 12 secrets from KeyVault
✓ Decrypted secrets locally

⚠ 2 conflicts detected:

  DATABASE_URL
    Local:  postgresql://localhost:5432/dev
    Remote: postgresql://db.example.com:5432/dev

  ? How do you want to resolve? (Use arrow keys)
    > Keep local
      Use remote
      Skip (keep both for now)

✓ Wrote 12 secrets to .env
```

#### FR-15: `keyvault push`

```
$ keyvault push

Parsing .env file...
✓ Found 12 secrets

Comparing with remote...
  + NEW_SECRET (new)
  ~ API_KEY (modified)
  - OLD_SECRET (deleted remotely, exists locally)

? Push these changes? (y/N) y

⠋ Encrypting secrets...
✓ Encrypted 12 secrets locally
⠋ Uploading to KeyVault...
✓ Pushed 12 secrets to Development

Summary:
  Created: 1
  Updated: 1
  Unchanged: 10
```

#### FR-16: `keyvault run <command>`

```
$ keyvault run npm start

Loading secrets for Development...
✓ Injected 12 environment variables

> my-app@1.0.0 start
> node server.js

Server listening on port 3000
```

**Run Command Implementation Details**:

```typescript
// src/commands/run.ts

import { spawn } from "child_process";
import chalk from "chalk";

export const runCommand = new Command("run")
  .description("Run a command with secrets injected as environment variables")
  .argument("<command...>", "Command and arguments to run")
  .option("-e, --env <environment>", "Environment to use", "development")
  .option("--no-inherit", "Don't inherit current environment variables")
  .action(async (commandParts: string[], options) => {
    // 1. Load and decrypt secrets
    const secrets = await loadDecryptedSecrets(options.env);

    // 2. Prepare environment
    const env = options.inherit
      ? { ...process.env, ...secrets }
      : secrets;

    // 3. Parse command
    const [cmd, ...args] = commandParts;

    // 4. Spawn child process
    const child = spawn(cmd, args, {
      env,
      stdio: "inherit", // Inherit stdin/stdout/stderr for TTY support
      shell: process.platform === "win32", // Use shell on Windows for .cmd/.bat
      windowsVerbatimArguments: process.platform === "win32",
    });

    // 5. Forward signals to child process
    const forwardSignal = (signal: NodeJS.Signals) => {
      if (child.pid) {
        process.kill(child.pid, signal);
      }
    };

    process.on("SIGINT", () => forwardSignal("SIGINT"));
    process.on("SIGTERM", () => forwardSignal("SIGTERM"));
    process.on("SIGHUP", () => forwardSignal("SIGHUP"));

    // 6. Exit with child's exit code
    child.on("exit", (code, signal) => {
      if (signal) {
        // Child was killed by signal
        process.exit(128 + (signal === "SIGINT" ? 2 : 15));
      }
      process.exit(code ?? 0);
    });

    child.on("error", (error) => {
      console.error(chalk.red(`Failed to start command: ${error.message}`));
      process.exit(1);
    });
  });
```

**Platform-Specific Behavior**:

| Behavior | macOS/Linux | Windows |
|----------|-------------|---------|
| Shell | Not used by default | Always used (for .cmd/.bat) |
| Signal forwarding | SIGINT, SIGTERM, SIGHUP | SIGINT only (others not supported) |
| TTY support | Full TTY inheritance | ConPTY inheritance |
| Exit codes | Direct from child | Direct from child |

**Interactive TTY Support**:
- `stdio: "inherit"` passes the terminal directly to the child
- Colors, cursor movement, and interactive prompts work correctly
- Ctrl+C is forwarded to the child process

**Important Notes**:
- Secrets are **never** written to disk during `run`
- Secrets are only in the child process's memory
- Parent environment can be excluded with `--no-inherit`
- Exit code is preserved from the child process

#### FR-17: `keyvault diff`

```
$ keyvault diff

Comparing .env with Development environment...

  DATABASE_URL
    Local:  postgresql://localhost:5432/dev
    Remote: postgresql://db.example.com:5432/dev

  + NEW_LOCAL_VAR (only in local)
  - OLD_REMOTE_VAR (only in remote)

3 differences found.
```

#### FR-18: `keyvault list`

```
$ keyvault list

Organizations:
  My Company (owner)
  Client Project (member)

Projects in My Company:
  Backend API
    - Development (12 secrets)
    - Staging (12 secrets)
    - Production (12 secrets)

  Frontend App
    - Development (8 secrets)
    - Production (8 secrets)
```

#### FR-19: `keyvault switch`

```
$ keyvault switch

? Select organization: (Use arrow keys)
  > My Company
    Client Project

Switched to My Company.
```

---

## 6. Database Schema

### 6.1 New Prisma Model: ApiToken

```prisma
// Add to prisma/schema.prisma

enum TokenPermission {
  READ
  WRITE
  ADMIN
}

enum TokenScopeType {
  ALL
  ORGANIZATION
  PROJECT
  ENVIRONMENT
}

model ApiToken {
  id              String            @id @default(cuid())
  userId          String

  name            String            // User-defined name
  tokenPrefix     String            // First 8 chars for identification (kv_xxxxx)
  tokenHash       String            @unique // SHA-256 of full token (indexed, unique)

  permissions     TokenPermission[] // Array of permissions [READ, WRITE, ADMIN]

  scopeType       TokenScopeType    @default(PROJECT) // Default to least privilege
  scopeId         String?           // ID of scoped resource (null if ALL)

  expiresAt       DateTime?         // Null = never expires (paid plans only)
  lastUsedAt      DateTime?
  lastUsedIp      String?           @db.VarChar(45) // IPv4 or IPv6
  lastUsedUserAgent String?         @db.VarChar(500) // Truncated User-Agent
  lastUsedSource  TokenSource?      // CLI, API, or INTEGRATION
  usageCount      Int               @default(0)

  revokedAt       DateTime?         // Null = active, set = soft-deleted

  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  user            User              @relation(fields: [userId], references: [id], onDelete: Cascade)

  // Indexes for common queries
  @@index([userId])                           // List user's tokens
  @@index([userId, revokedAt])                // List active tokens for user
  @@index([tokenHash])                        // Token lookup (covered by @unique but explicit for clarity)
  @@index([expiresAt, revokedAt])             // Expiration cron job
  @@index([scopeType, scopeId])               // Scope-based filtering
  @@index([lastUsedAt])                       // Inactive token detection
}

enum TokenSource {
  CLI
  API
  INTEGRATION
}
```

### 6.2 User Model Update

```prisma
// Add relation to User model

model User {
  // ... existing fields ...

  apiTokens       ApiToken[]
}
```

---

## 7. API Specifications

### 7.1 Token Management APIs

#### POST /api/tokens

Create a new API token.

```typescript
// Request
POST /api/tokens
Content-Type: application/json

{
  "name": "MacBook Pro CLI",
  "permissions": ["READ", "WRITE"],
  "scopeType": "PROJECT",
  "scopeId": "clproject123",
  "expiresAt": "2026-01-08T00:00:00Z"  // Or null for never
}

// Response 201
{
  "id": "cltoken123",
  "name": "MacBook Pro CLI",
  "tokenPrefix": "kv_xK9mN",
  "token": "kv_xK9mN2pQ4rS6tU8vW0xY2zA4bC6dE8fG0hI2jK4lM6nO", // ONLY RETURNED ONCE
  "permissions": ["READ", "WRITE"],
  "scopeType": "PROJECT",
  "scopeId": "clproject123",
  "expiresAt": "2026-01-08T00:00:00Z",
  "createdAt": "2025-12-08T00:00:00Z"
}
```

#### GET /api/tokens

List user's API tokens.

```typescript
// Request
GET /api/tokens

// Response 200
{
  "tokens": [
    {
      "id": "cltoken123",
      "name": "MacBook Pro CLI",
      "tokenPrefix": "kv_xK9mN",
      "permissions": ["READ", "WRITE"],
      "scopeType": "PROJECT",
      "scopeId": "clproject123",
      "scopeName": "Backend API",  // Resolved name
      "expiresAt": "2026-01-08T00:00:00Z",
      "lastUsedAt": "2025-12-08T12:00:00Z",
      "usageCount": 42,
      "createdAt": "2025-12-08T00:00:00Z",
      "isExpired": false,
      "isRevoked": false
    }
  ]
}
```

#### DELETE /api/tokens/:tokenId

Revoke a token (soft-delete).

```typescript
// Request
DELETE /api/tokens/cltoken123

// Response 200
{
  "success": true,
  "message": "Token revoked",
  "revokedAt": "2025-12-08T12:00:00Z"
}
```

**Revocation Semantics**:
- Soft-delete: Token record is kept for audit trail
- Immediate effect: Next API call with this token returns 401
- Audit log: `token.revoked` event created with reason
- Response to revoked token:
  ```json
  {
    "error": "token_revoked",
    "message": "This token has been revoked. Create a new token at https://keyvault.sh/dashboard/settings/tokens",
    "status": 401
  }
  ```

#### POST /api/tokens/:tokenId/rotate

Rotate (regenerate) a token. Creates a new token with same permissions/scope, revokes the old one.

```typescript
// Request
POST /api/tokens/cltoken123/rotate
Content-Type: application/json

{
  "reason": "scheduled_rotation"  // Optional: "scheduled_rotation" | "suspected_compromise" | "user_requested"
}

// Response 200
{
  "id": "cltoken456",              // New token ID
  "name": "MacBook Pro CLI",       // Same name as original
  "tokenPrefix": "kv_yZ8nM",       // New prefix
  "token": "kv_yZ8nM7oP9qR1sT3uV5wX7yA9bC1dE3fG5hI7jK9lM1nO",  // ONLY RETURNED ONCE
  "permissions": ["READ", "WRITE"], // Same permissions
  "scopeType": "PROJECT",          // Same scope
  "scopeId": "clproject123",       // Same scope ID
  "expiresAt": "2026-01-08T00:00:00Z", // Same expiration (or new if specified)
  "createdAt": "2025-12-08T12:00:00Z",
  "rotatedFrom": {
    "id": "cltoken123",
    "tokenPrefix": "kv_xK9mN",
    "revokedAt": "2025-12-08T12:00:00Z"
  }
}
```

**Rotation Implementation**:

```typescript
// app/api/tokens/[tokenId]/rotate/route.ts

export async function POST(
  request: NextRequest,
  { params }: { params: { tokenId: string } }
) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { reason } = await request.json().catch(() => ({}));

  // Find existing token
  const existingToken = await prisma.apiToken.findUnique({
    where: { id: params.tokenId, userId: session.user.id },
  });

  if (!existingToken || existingToken.revokedAt) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  // Generate new token
  const newRawToken = `kv_${generateSecureToken(32)}`;
  const newTokenHash = hashToken(newRawToken);
  const newTokenPrefix = newRawToken.slice(0, 8);

  // Transaction: revoke old, create new
  const [revokedToken, newToken] = await prisma.$transaction([
    prisma.apiToken.update({
      where: { id: existingToken.id },
      data: { revokedAt: new Date() },
    }),
    prisma.apiToken.create({
      data: {
        userId: session.user.id,
        name: existingToken.name,
        tokenPrefix: newTokenPrefix,
        tokenHash: newTokenHash,
        permissions: existingToken.permissions,
        scopeType: existingToken.scopeType,
        scopeId: existingToken.scopeId,
        expiresAt: existingToken.expiresAt,
      },
    }),
  ]);

  // Audit log
  await createAuditLog({
    userId: session.user.id,
    action: AUDIT_ACTIONS.TOKEN_ROTATED,
    resourceType: "api_token",
    resourceId: newToken.id,
    metadata: {
      oldTokenId: existingToken.id,
      oldTokenPrefix: existingToken.tokenPrefix,
      newTokenPrefix,
      reason: reason || "user_requested",
    },
  });

  return NextResponse.json({
    ...newToken,
    token: newRawToken, // Only time we return the actual token
    rotatedFrom: {
      id: existingToken.id,
      tokenPrefix: existingToken.tokenPrefix,
      revokedAt: revokedToken.revokedAt,
    },
  });
}
```

### 7.2 Permission Checking

```typescript
// lib/auth/token-permissions.ts

export function checkTokenPermission(
  token: ApiToken,
  requiredPermission: TokenPermission,
  resourceType: 'organization' | 'project' | 'environment',
  resourceId: string
): boolean {
  // Check if token has required permission
  if (!token.permissions.includes(requiredPermission)) {
    return false;
  }

  // Check scope
  switch (token.scopeType) {
    case 'ALL':
      return true;

    case 'ORGANIZATION':
      // Check if resource is in the scoped organization
      return isResourceInOrganization(resourceId, token.scopeId);

    case 'PROJECT':
      // Check if resource is the scoped project or its environment
      return isResourceInProject(resourceId, resourceType, token.scopeId);

    case 'ENVIRONMENT':
      // Check if resource is the exact scoped environment
      return resourceType === 'environment' && resourceId === token.scopeId;

    default:
      return false;
  }
}
```

### 7.3 Permissions-to-API Mapping

Complete mapping of permissions to API operations:

| API Endpoint | Method | Required Permission | Scope Check |
|--------------|--------|---------------------|-------------|
| `/api/cli/user` | GET | READ | None (user info only) |
| `/api/cli/projects` | GET | READ | Organization scope |
| `/api/cli/secrets` | GET | READ | Environment scope |
| `/api/cli/secrets/push` | POST | WRITE | Environment scope |
| `/api/tokens` | GET | N/A | User's own tokens only |
| `/api/tokens` | POST | N/A | User's own tokens only |
| `/api/tokens/:id` | DELETE | N/A | User's own tokens only |
| `/api/tokens/:id/rotate` | POST | N/A | User's own tokens only |

**Permission Levels**:

| Permission | Capabilities |
|------------|--------------|
| `READ` | Pull secrets, list projects/environments, view project details |
| `WRITE` | All READ + push secrets, create/update/delete secrets |
| `ADMIN` | All WRITE + manage project members, create environments, manage project settings |

**Scope Enforcement**:

```typescript
// lib/auth/scope-check.ts

export async function assertTokenScope(
  token: ApiToken,
  resourceType: "organization" | "project" | "environment",
  resourceId: string
): Promise<void> {
  // ALL scope: no restrictions
  if (token.scopeType === "ALL") {
    return;
  }

  // Get resource hierarchy
  const hierarchy = await getResourceHierarchy(resourceType, resourceId);

  switch (token.scopeType) {
    case "ORGANIZATION":
      if (hierarchy.organizationId !== token.scopeId) {
        throw new HttpError(
          "This token doesn't have access to this organization",
          403,
          "scope_denied"
        );
      }
      break;

    case "PROJECT":
      if (hierarchy.projectId !== token.scopeId) {
        throw new HttpError(
          "This token doesn't have access to this project",
          403,
          "scope_denied"
        );
      }
      break;

    case "ENVIRONMENT":
      if (hierarchy.environmentId !== token.scopeId) {
        throw new HttpError(
          "This token doesn't have access to this environment",
          403,
          "scope_denied"
        );
      }
      break;
  }
}

// Helper to get resource hierarchy
async function getResourceHierarchy(
  resourceType: "organization" | "project" | "environment",
  resourceId: string
): Promise<{
  organizationId: string;
  projectId?: string;
  environmentId?: string;
}> {
  switch (resourceType) {
    case "organization":
      return { organizationId: resourceId };

    case "project":
      const project = await prisma.project.findUnique({
        where: { id: resourceId },
        select: { organizationId: true },
      });
      if (!project) throw new HttpError("Project not found", 404);
      return { organizationId: project.organizationId, projectId: resourceId };

    case "environment":
      const env = await prisma.environment.findUnique({
        where: { id: resourceId },
        include: { project: { select: { organizationId: true } } },
      });
      if (!env) throw new HttpError("Environment not found", 404);
      return {
        organizationId: env.project.organizationId,
        projectId: env.projectId,
        environmentId: resourceId,
      };
  }
}
```

---

## 8. CLI Specifications

### 8.1 Package Structure

```
packages/cli/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts              # Entry point, command registration
│   ├── commands/
│   │   ├── login.ts          # keyvault login
│   │   ├── logout.ts         # keyvault logout
│   │   ├── unlock.ts         # keyvault unlock
│   │   ├── lock.ts           # keyvault lock
│   │   ├── init.ts           # keyvault init
│   │   ├── pull.ts           # keyvault pull
│   │   ├── push.ts           # keyvault push
│   │   ├── run.ts            # keyvault run <cmd>
│   │   ├── diff.ts           # keyvault diff
│   │   ├── list.ts           # keyvault list
│   │   └── switch.ts         # keyvault switch
│   ├── lib/
│   │   ├── api.ts            # HTTP client for KeyVault API
│   │   ├── config.ts         # Config file management
│   │   ├── crypto.ts         # PBKDF2, AES-GCM, key derivation
│   │   ├── env-parser.ts     # .env file parsing (copy from web)
│   │   ├── vault-session.ts  # Local vault key caching
│   │   ├── prompts.ts        # Interactive prompts (inquirer)
│   │   └── output.ts         # Console output helpers (ora, chalk)
│   └── types/
│       └── index.ts          # TypeScript types
├── bin/
│   └── keyvault.js           # CLI entry point (#!/usr/bin/env node)
└── README.md
```

### 8.2 package.json

```json
{
  "name": "@keyvault/cli",
  "version": "1.0.0",
  "description": "KeyVault CLI - Sync secrets to your local environment",
  "bin": {
    "keyvault": "./bin/keyvault.js",
    "kv": "./bin/keyvault.js"
  },
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "files": ["dist", "bin"],
  "scripts": {
    "build": "tsup src/index.ts --format esm,cjs --dts",
    "dev": "tsup src/index.ts --watch",
    "lint": "eslint src/",
    "prepublishOnly": "npm run build"
  },
  "dependencies": {
    "commander": "^12.0.0",
    "inquirer": "^9.2.0",
    "ora": "^8.0.0",
    "chalk": "^5.3.0",
    "conf": "^12.0.0",
    "node-fetch": "^3.3.0",
    "dotenv": "^16.0.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "@types/inquirer": "^9.0.0",
    "tsup": "^8.0.0",
    "typescript": "^5.0.0"
  },
  "engines": {
    "node": ">=18.0.0"
  },
  "repository": {
    "type": "git",
    "url": "https://github.com/keyvault/keyvault"
  },
  "keywords": ["keyvault", "secrets", "env", "cli", "environment-variables"],
  "author": "KeyVault",
  "license": "MIT"
}
```

### 8.3 Config File Structure

#### ~/.keyvault/config.json (Global)

```json
{
  "apiToken": "kv_xK9mN2pQ4rS6tU8vW0xY2zA4bC6dE8fG0hI2jK4lM6nO",
  "apiUrl": "https://keyvault.sh",
  "defaultOrganizationId": "clorg123",
  "user": {
    "id": "cluser123",
    "email": "dev@example.com"
  }
}
```

#### ~/.keyvault/vault-session (Encrypted vault key cache)

```json
{
  "userId": "cluser123",
  "encryptedVaultKey": "base64...",  // Vault key encrypted with machine key
  "encryptedVaultKeyIV": "base64...",
  "expiresAt": "2025-12-09T00:00:00Z",
  "kdfSalt": "base64..."  // To verify correct password
}
```

#### .keyvault.json (Per-project)

```json
{
  "project": "clproject123",
  "organization": "clorg123",
  "environments": {
    "development": ".env",
    "staging": ".env.staging",
    "production": ".env.production"
  },
  "defaultEnvironment": "development"
}
```

### 8.4.1 Config Defaults & Overrides

**Global Config Defaults** (`~/.keyvault/config.json`):

```typescript
// Default values applied if not set
const CONFIG_DEFAULTS = {
  apiUrl: "https://keyvault.sh",
  telemetry: undefined,           // Prompt on first use
  updateCheck: true,              // Check for updates
  vaultSessionTTL: 86400000,      // 24 hours in ms
  defaultScope: "PROJECT",        // Recommended least privilege
};
```

**Environment Variable Overrides**:

| Env Variable | Config Key | Description |
|--------------|------------|-------------|
| `KEYVAULT_API_URL` | `apiUrl` | API base URL |
| `KEYVAULT_TOKEN` | `apiToken` | API token (for CI/CD) |
| `KEYVAULT_TELEMETRY` | `telemetry` | "0" to disable |
| `KEYVAULT_NO_UPDATE_CHECK` | `updateCheck` | "1" to disable |
| `DO_NOT_TRACK` | `telemetry` | Standard opt-out |

**Priority Order** (highest to lowest):
1. Command-line flags (`--env production`)
2. Environment variables (`KEYVAULT_TOKEN`)
3. Project config (`.keyvault.json`)
4. Global config (`~/.keyvault/config.json`)
5. Built-in defaults

**Project Config Defaults** (`.keyvault.json`):

```typescript
// Generated by `keyvault init`
const PROJECT_CONFIG_DEFAULTS = {
  environments: {
    development: ".env",
    staging: ".env.staging",
    production: ".env.production",
  },
  defaultEnvironment: "development",
};
```

### 8.4 Crypto Implementation

```typescript
// src/lib/crypto.ts

import { createHash, createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from 'crypto';

const KDF_ITERATIONS = 600000;
const KDF_HASH = 'sha256';
const KDF_KEY_LENGTH = 32; // 256 bits

/**
 * Derive KEK from master password using PBKDF2
 * MUST match web implementation exactly!
 */
export function deriveKEK(password: string, salt: Buffer): Buffer {
  return pbkdf2Sync(password, salt, KDF_ITERATIONS, KDF_KEY_LENGTH, KDF_HASH);
}

/**
 * Unwrap vault key using KEK
 */
export function unwrapVaultKey(
  wrappedVaultKey: Buffer,
  wrappedKeyIV: Buffer,
  kek: Buffer,
  userId: string
): Buffer {
  const aad = Buffer.from(`user:${userId}`);

  const decipher = createDecipheriv('aes-256-gcm', kek, wrappedKeyIV);
  decipher.setAAD(aad);

  // Extract auth tag (last 16 bytes of wrapped key)
  const authTag = wrappedVaultKey.slice(-16);
  const ciphertext = wrappedVaultKey.slice(0, -16);

  decipher.setAuthTag(authTag);

  const vaultKey = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final()
  ]);

  return vaultKey;
}

/**
 * Unwrap project vault key
 */
export function unwrapProjectKey(
  wrappedProjectKey: Buffer,
  wrappedKeyIV: Buffer,
  personalVaultKey: Buffer,
  userId: string,
  projectId: string
): Buffer {
  const aad = Buffer.from(`user:${userId}|project:${projectId}`);

  const decipher = createDecipheriv('aes-256-gcm', personalVaultKey, wrappedKeyIV);
  decipher.setAAD(aad);

  const authTag = wrappedProjectKey.slice(-16);
  const ciphertext = wrappedProjectKey.slice(0, -16);

  decipher.setAuthTag(authTag);

  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final()
  ]);
}

/**
 * Decrypt secret value
 */
export function decryptSecret(
  encryptedValue: Buffer,
  encryptedValueIV: Buffer,
  projectVaultKey: Buffer,
  metadata: { orgId: string; projectId: string; envId: string; secretId: string }
): string {
  const aad = Buffer.from(
    `org:${metadata.orgId}:project:${metadata.projectId}:env:${metadata.envId}:secret:${metadata.secretId}`
  );

  const decipher = createDecipheriv('aes-256-gcm', projectVaultKey, encryptedValueIV);
  decipher.setAAD(aad);

  const authTag = encryptedValue.slice(-16);
  const ciphertext = encryptedValue.slice(0, -16);

  decipher.setAuthTag(authTag);

  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final()
  ]).toString('utf8');
}

/**
 * Encrypt secret value
 */
export function encryptSecret(
  value: string,
  projectVaultKey: Buffer,
  metadata: { orgId: string; projectId: string; envId: string; secretId: string }
): { encryptedValue: Buffer; iv: Buffer } {
  const iv = randomBytes(12);
  const aad = Buffer.from(
    `org:${metadata.orgId}:project:${metadata.projectId}:env:${metadata.envId}:secret:${metadata.secretId}`
  );

  const cipher = createCipheriv('aes-256-gcm', projectVaultKey, iv);
  cipher.setAAD(aad);

  const encrypted = Buffer.concat([
    cipher.update(value, 'utf8'),
    cipher.final(),
    cipher.getAuthTag()
  ]);

  return { encryptedValue: encrypted, iv };
}

/**
 * Generate machine-specific key for vault session encryption
 */
export function getMachineKey(): Buffer {
  // Use machine-specific data to derive a key
  const machineId = process.env.HOME || process.env.USERPROFILE || 'default';
  return createHash('sha256').update(`keyvault-machine:${machineId}`).digest();
}
```

### 8.5 Auto-Update Notifications

The CLI checks for updates and notifies users when a new version is available.

```typescript
// src/lib/update-check.ts

import { getConfig, updateConfig } from "./config";

const UPDATE_CHECK_INTERVAL = 24 * 60 * 60 * 1000; // 24 hours
const NPM_REGISTRY = "https://registry.npmjs.org/@keyvault/cli";

interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
}

/**
 * Check for CLI updates (non-blocking, cached)
 */
export async function checkForUpdates(): Promise<UpdateInfo | null> {
  const config = getConfig();
  const now = Date.now();

  // Skip if checked recently
  if (config.lastUpdateCheck && now - config.lastUpdateCheck < UPDATE_CHECK_INTERVAL) {
    // Return cached result if available
    if (config.latestVersion && config.latestVersion !== CLI_VERSION) {
      return {
        currentVersion: CLI_VERSION,
        latestVersion: config.latestVersion,
        updateAvailable: true,
      };
    }
    return null;
  }

  try {
    const response = await fetch(NPM_REGISTRY, {
      signal: AbortSignal.timeout(3000), // Don't block on slow network
    });

    if (!response.ok) return null;

    const data = await response.json();
    const latestVersion = data["dist-tags"]?.latest;

    // Update cache
    updateConfig({
      lastUpdateCheck: now,
      latestVersion,
    });

    if (latestVersion && latestVersion !== CLI_VERSION) {
      return {
        currentVersion: CLI_VERSION,
        latestVersion,
        updateAvailable: true,
      };
    }
  } catch {
    // Silently ignore update check failures
  }

  return null;
}

/**
 * Display update notification if available
 */
export async function showUpdateNotification() {
  const update = await checkForUpdates();

  if (update?.updateAvailable) {
    console.log(
      chalk.yellow(
        `\n╭───────────────────────────────────────────────────────╮`
      )
    );
    console.log(
      chalk.yellow(
        `│  Update available: ${chalk.gray(update.currentVersion)} → ${chalk.green(update.latestVersion)}                  │`
      )
    );
    console.log(
      chalk.yellow(
        `│  Run ${chalk.cyan("npm update -g @keyvault/cli")} to update       │`
      )
    );
    console.log(
      chalk.yellow(
        `╰───────────────────────────────────────────────────────╯\n`
      )
    );
  }
}
```

**Update Check Behavior**:
- Runs asynchronously after command completion (non-blocking)
- Checks npm registry at most once per 24 hours
- Cached in `~/.keyvault/config.json`
- Silently fails on network errors
- Displays banner only when update is available

**Disable Update Checks**:
```bash
# Environment variable
KEYVAULT_NO_UPDATE_CHECK=1 keyvault pull

# Config file
keyvault config set updateCheck false
```

### 8.6 Conflict Policy & Force Flags

```typescript
// Conflict resolution options for pull/push commands

interface ConflictOptions {
  force?: boolean;        // --force: Overwrite without prompting
  keepLocal?: boolean;    // --keep-local: Always keep local values
  keepRemote?: boolean;   // --keep-remote: Always use remote values
  skipConflicts?: boolean; // --skip: Skip conflicting keys
}

// Pull command with conflict flags
export const pullCommand = new Command("pull")
  .option("-f, --force", "Overwrite local .env without prompting for conflicts")
  .option("--keep-local", "Keep local values for all conflicts")
  .option("--keep-remote", "Use remote values for all conflicts (same as --force)")
  .option("--skip", "Skip conflicting keys, only add new ones")
  .action(async (options: ConflictOptions) => {
    // Conflict resolution logic
    if (conflicts.length > 0) {
      if (options.force || options.keepRemote) {
        // Use all remote values
        console.log(chalk.yellow(`Overwriting ${conflicts.length} local values with remote...`));
      } else if (options.keepLocal) {
        // Keep all local values
        console.log(chalk.yellow(`Keeping ${conflicts.length} local values...`));
        conflicts.forEach(c => decryptedSecrets[c.key] = c.local);
      } else if (options.skipConflicts) {
        // Skip conflicting keys entirely
        console.log(chalk.yellow(`Skipping ${conflicts.length} conflicting keys...`));
        conflicts.forEach(c => delete decryptedSecrets[c.key]);
      } else {
        // Interactive prompt (default)
        await promptForConflictResolution(conflicts, decryptedSecrets);
      }
    }
  });

// Push command with conflict flags
export const pushCommand = new Command("push")
  .option("-f, --force", "Push all secrets, overwriting remote conflicts")
  .option("--dry-run", "Show what would be pushed without making changes")
  .action(async (options) => {
    if (options.dryRun) {
      // Show diff without pushing
      showDryRunOutput(changes);
      return;
    }

    if (conflicts.length > 0 && !options.force) {
      console.error(chalk.red(`\n${conflicts.length} conflicts detected.`));
      console.error(chalk.yellow("Remote was modified since your last pull."));
      console.error(chalk.gray("Run 'keyvault pull' first, or use '--force' to overwrite.\n"));
      process.exit(1);
    }
  });
```

**Conflict Resolution Priority**:

| Flag | Pull Behavior | Push Behavior |
|------|--------------|---------------|
| (none) | Interactive prompt | Fail if conflicts |
| `--force` | Use remote values | Overwrite remote |
| `--keep-local` | Keep local values | N/A |
| `--keep-remote` | Use remote values | N/A |
| `--skip` | Skip conflicts | N/A |
| `--dry-run` | N/A | Show diff only |

### 8.7 Command Implementation Example

```typescript
// src/commands/pull.ts

import { Command } from 'commander';
import ora from 'ora';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { getConfig, getProjectConfig } from '../lib/config';
import { api } from '../lib/api';
import { getVaultKey, ensureVaultUnlocked } from '../lib/vault-session';
import { unwrapProjectKey, decryptSecret } from '../lib/crypto';
import { parseEnvFile, serializeEnvFile } from '../lib/env-parser';
import fs from 'fs/promises';

export const pullCommand = new Command('pull')
  .description('Pull secrets from KeyVault to local .env file')
  .option('-e, --env <environment>', 'Environment to pull from')
  .option('-f, --force', 'Overwrite local changes without prompting')
  .action(async (options) => {
    const spinner = ora();

    try {
      // 1. Load config
      const config = getConfig();
      if (!config.apiToken) {
        console.error(chalk.red('Not logged in. Run `keyvault login` first.'));
        process.exit(1);
      }

      const projectConfig = getProjectConfig();
      if (!projectConfig) {
        console.error(chalk.red('No project configured. Run `keyvault init` first.'));
        process.exit(1);
      }

      // 2. Ensure vault is unlocked
      spinner.start('Checking vault status...');
      await ensureVaultUnlocked();
      spinner.succeed('Vault unlocked');

      // 3. Determine environment
      const envName = options.env || projectConfig.defaultEnvironment;
      const envFile = projectConfig.environments[envName];

      if (!envFile) {
        console.error(chalk.red(`Unknown environment: ${envName}`));
        console.log(`Available: ${Object.keys(projectConfig.environments).join(', ')}`);
        process.exit(1);
      }

      // 4. Fetch secrets from API
      spinner.start(`Fetching secrets for ${envName}...`);
      const response = await api.get('/cli/secrets', {
        projectId: projectConfig.project,
        environment: envName
      });
      spinner.succeed(`Fetched ${response.secrets.length} secrets`);

      // 5. Decrypt secrets locally
      spinner.start('Decrypting secrets...');
      const vaultKey = await getVaultKey();

      const projectKey = unwrapProjectKey(
        Buffer.from(response.userProjectKey.wrappedProjectKey, 'base64'),
        Buffer.from(response.userProjectKey.wrappedKeyIV, 'base64'),
        vaultKey,
        config.user.id,
        projectConfig.project
      );

      const decryptedSecrets: Record<string, string> = {};
      for (const secret of response.secrets) {
        decryptedSecrets[secret.key] = decryptSecret(
          Buffer.from(secret.encryptedValue, 'base64'),
          Buffer.from(secret.encryptedValueIV, 'base64'),
          projectKey,
          {
            orgId: response.project.organizationId,
            projectId: response.project.id,
            envId: response.environment.id,
            secretId: secret.id
          }
        );
      }
      spinner.succeed('Decrypted secrets locally');

      // 6. Check for conflicts with local .env
      let localSecrets: Record<string, string> = {};
      try {
        const localContent = await fs.readFile(envFile, 'utf8');
        const parsed = parseEnvFile(localContent);
        localSecrets = Object.fromEntries(parsed.map(s => [s.key, s.value]));
      } catch {
        // File doesn't exist, no conflicts
      }

      const conflicts: Array<{ key: string; local: string; remote: string }> = [];
      for (const [key, remoteValue] of Object.entries(decryptedSecrets)) {
        if (localSecrets[key] && localSecrets[key] !== remoteValue) {
          conflicts.push({ key, local: localSecrets[key], remote: remoteValue });
        }
      }

      // 7. Handle conflicts
      if (conflicts.length > 0 && !options.force) {
        console.log(chalk.yellow(`\n${conflicts.length} conflicts detected:\n`));

        for (const conflict of conflicts) {
          console.log(chalk.bold(`  ${conflict.key}`));
          console.log(chalk.gray(`    Local:  ${conflict.local.slice(0, 50)}...`));
          console.log(chalk.gray(`    Remote: ${conflict.remote.slice(0, 50)}...`));
          console.log();
        }

        const { resolution } = await inquirer.prompt([
          {
            type: 'list',
            name: 'resolution',
            message: 'How do you want to resolve conflicts?',
            choices: [
              { name: 'Use remote (overwrite local)', value: 'remote' },
              { name: 'Keep local (skip conflicting)', value: 'local' },
              { name: 'Cancel', value: 'cancel' }
            ]
          }
        ]);

        if (resolution === 'cancel') {
          console.log(chalk.yellow('Pull cancelled.'));
          process.exit(0);
        }

        if (resolution === 'local') {
          // Keep local values for conflicts
          for (const conflict of conflicts) {
            decryptedSecrets[conflict.key] = conflict.local;
          }
        }
      }

      // 8. Write to .env file
      const envContent = serializeEnvFile(decryptedSecrets);
      await fs.writeFile(envFile, envContent);

      console.log(chalk.green(`\n✓ Wrote ${Object.keys(decryptedSecrets).length} secrets to ${envFile}`));

    } catch (error) {
      spinner.fail();
      console.error(chalk.red(`Error: ${error.message}`));
      process.exit(1);
    }
  });
```

### 8.8 Vault Unlock Security

Rate limit failed unlock attempts to prevent brute-force attacks on the master password.

**Rate Limit Schedule**:

| Attempt | Delay | Message |
|---------|-------|---------|
| 1-3 | None | "Incorrect password" |
| 4-5 | 5 seconds | "Incorrect password. Please wait 5 seconds." |
| 6-10 | 30 seconds | "Too many attempts. Please wait 30 seconds." |
| 11+ | 5 minutes | "Account locked. Please wait 5 minutes or reset via web." |

**Implementation**:

```typescript
// src/lib/unlock-rate-limit.ts

import fs from "fs/promises";
import path from "path";
import chalk from "chalk";

const ATTEMPTS_FILE = path.join(
  process.env.HOME || process.env.USERPROFILE || "",
  ".keyvault",
  "unlock-attempts.json"
);

interface UnlockAttempts {
  count: number;
  lastAttempt: number;
  lockedUntil?: number;
}

export async function checkUnlockRateLimit(): Promise<void> {
  const attempts = await loadAttempts();
  const now = Date.now();

  // Check if currently locked
  if (attempts.lockedUntil && now < attempts.lockedUntil) {
    const waitSeconds = Math.ceil((attempts.lockedUntil - now) / 1000);
    throw new Error(
      `Too many failed attempts. Please wait ${formatWaitTime(waitSeconds)} before trying again.`
    );
  }
}

export async function recordFailedAttempt(): Promise<void> {
  const attempts = await loadAttempts();
  const now = Date.now();

  attempts.count += 1;
  attempts.lastAttempt = now;

  // Calculate lockout duration
  if (attempts.count >= 11) {
    attempts.lockedUntil = now + 5 * 60 * 1000; // 5 minutes
    console.error(chalk.red("\nToo many failed attempts. Locked for 5 minutes."));
    console.error(chalk.yellow("You can reset this via the web dashboard.\n"));
  } else if (attempts.count >= 6) {
    attempts.lockedUntil = now + 30 * 1000; // 30 seconds
    console.error(chalk.yellow("\nToo many attempts. Please wait 30 seconds.\n"));
  } else if (attempts.count >= 4) {
    attempts.lockedUntil = now + 5 * 1000; // 5 seconds
    console.error(chalk.yellow("\nIncorrect password. Please wait 5 seconds.\n"));
  }

  await saveAttempts(attempts);
}

export async function resetUnlockAttempts(): Promise<void> {
  await saveAttempts({ count: 0, lastAttempt: 0 });
}

async function loadAttempts(): Promise<UnlockAttempts> {
  try {
    const data = await fs.readFile(ATTEMPTS_FILE, "utf-8");
    return JSON.parse(data);
  } catch {
    return { count: 0, lastAttempt: 0 };
  }
}

async function saveAttempts(attempts: UnlockAttempts): Promise<void> {
  const dir = path.dirname(ATTEMPTS_FILE);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(ATTEMPTS_FILE, JSON.stringify(attempts), { mode: 0o600 });
}

function formatWaitTime(seconds: number): string {
  if (seconds >= 60) {
    const minutes = Math.ceil(seconds / 60);
    return `${minutes} minute${minutes > 1 ? "s" : ""}`;
  }
  return `${seconds} second${seconds > 1 ? "s" : ""}`;
}
```

**Integration with Unlock Command**:

```typescript
// src/commands/unlock.ts

import { checkUnlockRateLimit, recordFailedAttempt, resetUnlockAttempts } from "../lib/unlock-rate-limit";

export const unlockCommand = new Command("unlock")
  .description("Unlock your vault with your master password")
  .action(async () => {
    try {
      // Check rate limit before prompting
      await checkUnlockRateLimit();

      const { password } = await inquirer.prompt([
        {
          type: "password",
          name: "password",
          message: "Enter your master password:",
          mask: "*",
        },
      ]);

      const spinner = ora("Deriving vault key...").start();

      try {
        await unlockVault(password);
        spinner.succeed("Vault unlocked");

        // Reset attempts on success
        await resetUnlockAttempts();

        console.log(chalk.green("\nSession expires in 24 hours.\n"));
      } catch (error) {
        spinner.fail("Incorrect password");

        // Record failed attempt
        await recordFailedAttempt();

        process.exit(1);
      }
    } catch (error) {
      // Rate limit error
      console.error(chalk.red(`\n${error.message}\n`));
      process.exit(1);
    }
  });
```

**Security Considerations**:
- Attempts file stored with 0600 permissions (user-only read/write)
- Counter persists across CLI invocations
- Reset on successful unlock
- Web dashboard can reset lockout (future enhancement)
- No network dependency for rate limiting (works offline)

---

## 9. Frontend UI Specifications

### 9.1 Token Management Page

**Location**: `/dashboard/settings/tokens`

**Components**:

```tsx
// app/(dashboard)/dashboard/settings/tokens/page.tsx

export default function TokensPage() {
  return (
    <div className="flex flex-1 flex-col gap-8 p-4 md:p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">API Tokens</h1>
          <p className="text-muted-foreground text-sm">
            Manage API tokens for CLI and integrations
          </p>
        </div>
        <CreateTokenDialog />
      </div>

      {/* Token List */}
      <TokenList />
    </div>
  );
}
```

### 9.2 Create Token Dialog

```tsx
// components/tokens/create-token-dialog.tsx

interface CreateTokenDialogProps {}

export function CreateTokenDialog({}: CreateTokenDialogProps) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'form' | 'created'>('form');
  const [createdToken, setCreatedToken] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [permissions, setPermissions] = useState<TokenPermission[]>(['READ']);
  const [scopeType, setScopeType] = useState<TokenScopeType>('ALL');
  const [scopeId, setScopeId] = useState<string | null>(null);
  const [expiresIn, setExpiresIn] = useState<string>('30d');

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          Create Token
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-[500px]">
        {step === 'form' ? (
          <>
            <DialogHeader>
              <DialogTitle>Create API Token</DialogTitle>
              <DialogDescription>
                Create a new token for CLI or API access
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              {/* Token Name */}
              <div className="space-y-2">
                <Label htmlFor="name">Token Name</Label>
                <Input
                  id="name"
                  placeholder="e.g., MacBook Pro CLI"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              {/* Permissions */}
              <div className="space-y-2">
                <Label>Permissions</Label>
                <div className="flex gap-2">
                  {['READ', 'WRITE', 'ADMIN'].map((perm) => (
                    <Button
                      key={perm}
                      variant={permissions.includes(perm) ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => togglePermission(perm)}
                    >
                      {perm}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Scope */}
              <div className="space-y-2">
                <Label>Scope</Label>
                <Select value={scopeType} onValueChange={setScopeType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PROJECT">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">Recommended</Badge>
                        Project
                      </div>
                    </SelectItem>
                    <SelectItem value="ENVIRONMENT">Environment</SelectItem>
                    <SelectItem value="ORGANIZATION">Organization</SelectItem>
                    <SelectItem value="ALL">
                      <div className="flex items-center gap-2">
                        All Resources
                        <Badge variant="secondary" className="text-xs text-yellow-600">Broad access</Badge>
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>

                {/* Cascading scope selector */}
                {scopeType !== 'ALL' && (
                  <ScopeSelector
                    scopeType={scopeType}
                    value={scopeId}
                    onChange={setScopeId}
                  />
                )}
              </div>

### 9.2.1 Environment Selection UX

**Cascading Scope Selector**: When user selects a scope type, show cascading dropdowns.

```tsx
// components/tokens/scope-selector.tsx

function ScopeSelector({ scopeType, value, onChange }) {
  const [orgId, setOrgId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);

  // Load organizations user belongs to
  const { data: orgs } = useQuery({
    queryKey: ["user-organizations"],
    queryFn: () => fetch("/api/user/organizations").then(r => r.json()),
  });

  // Load projects when org is selected
  const { data: projects } = useQuery({
    queryKey: ["projects", orgId],
    queryFn: () => fetch(`/api/projects?organizationId=${orgId}`).then(r => r.json()),
    enabled: !!orgId && scopeType !== "ORGANIZATION",
  });

  // Load environments when project is selected
  const { data: environments } = useQuery({
    queryKey: ["environments", projectId],
    queryFn: () => fetch(`/api/environments?projectId=${projectId}`).then(r => r.json()),
    enabled: !!projectId && scopeType === "ENVIRONMENT",
  });

  return (
    <div className="space-y-2 mt-2 pl-4 border-l-2 border-muted">
      {/* Organization selector - always shown for non-ALL scopes */}
      <div className="space-y-1">
        <Label className="text-sm text-muted-foreground">Organization</Label>
        <Select value={orgId || ""} onValueChange={(v) => {
          setOrgId(v);
          setProjectId(null);
          if (scopeType === "ORGANIZATION") onChange(v);
        }}>
          <SelectTrigger>
            <SelectValue placeholder="Select organization..." />
          </SelectTrigger>
          <SelectContent>
            {orgs?.organizations?.map((org) => (
              <SelectItem key={org.id} value={org.id}>
                {org.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Project selector - shown for PROJECT and ENVIRONMENT scopes */}
      {(scopeType === "PROJECT" || scopeType === "ENVIRONMENT") && orgId && (
        <div className="space-y-1">
          <Label className="text-sm text-muted-foreground">Project</Label>
          <Select value={projectId || ""} onValueChange={(v) => {
            setProjectId(v);
            if (scopeType === "PROJECT") onChange(v);
          }}>
            <SelectTrigger>
              <SelectValue placeholder="Select project..." />
            </SelectTrigger>
            <SelectContent>
              {projects?.projects?.map((project) => (
                <SelectItem key={project.id} value={project.id}>
                  {project.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Environment selector - shown only for ENVIRONMENT scope */}
      {scopeType === "ENVIRONMENT" && projectId && (
        <div className="space-y-1">
          <Label className="text-sm text-muted-foreground">Environment</Label>
          <Select value={value || ""} onValueChange={onChange}>
            <SelectTrigger>
              <SelectValue placeholder="Select environment..." />
            </SelectTrigger>
            <SelectContent>
              {environments?.environments?.map((env) => (
                <SelectItem key={env.id} value={env.id}>
                  <div className="flex items-center gap-2">
                    <div
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: env.color }}
                    />
                    {env.name}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  );
}
```

**UX Guidelines**:
- Default scope to PROJECT (most secure common choice)
- Show "Recommended" badge on PROJECT scope
- Show "Broad access" warning on ALL scope
- Use cascading dropdowns (Org → Project → Environment)
- Color-code environments with their configured colors
- Disable "Create" button until valid scope is selected

### 9.2.2 Expiration Selection

```tsx
              {/* Expiration */}
              <div className="space-y-2">
                <Label>Expiration</Label>
                <Select value={expiresIn} onValueChange={setExpiresIn}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="30m">30 minutes</SelectItem>
                    <SelectItem value="1h">1 hour</SelectItem>
                    <SelectItem value="1d">1 day</SelectItem>
                    <SelectItem value="30d">30 days</SelectItem>
                    <SelectItem value="90d">90 days</SelectItem>
                    <SelectItem value="1y">1 year</SelectItem>
                    <SelectItem value="never">Never</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleCreate} disabled={!name}>
                Create Token
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Token Created</DialogTitle>
              <DialogDescription>
                Copy your token now. You won't be able to see it again!
              </DialogDescription>
            </DialogHeader>

            <div className="py-4">
              <Alert variant="warning" className="mb-4">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  This token will only be shown once. Copy it now!
                </AlertDescription>
              </Alert>

              <div className="relative">
                <Input
                  value={createdToken}
                  readOnly
                  className="pr-10 font-mono text-sm"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1"
                  onClick={() => copyToClipboard(createdToken)}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <DialogFooter>
              <Button onClick={() => { setOpen(false); setStep('form'); }}>
                Done
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
```

### 9.3 Token List with Filters and Badges

```tsx
// components/tokens/token-list.tsx

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Filter options
type TokenFilter = "all" | "active" | "expired" | "revoked";
type PermissionFilter = "all" | "READ" | "WRITE" | "ADMIN";

export function TokenList() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<TokenFilter>("active");
  const [permissionFilter, setPermissionFilter] = useState<PermissionFilter>("all");

  const { data: tokens, isLoading } = useQuery({
    queryKey: ["api-tokens"],
    queryFn: () => fetch("/api/tokens").then((r) => r.json()),
  });

  // Apply filters
  const filteredTokens = tokens?.tokens?.filter((token) => {
    // Search filter
    if (search && !token.name.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }

    // Status filter
    if (statusFilter === "active" && (token.isExpired || token.isRevoked)) {
      return false;
    }
    if (statusFilter === "expired" && !token.isExpired) return false;
    if (statusFilter === "revoked" && !token.isRevoked) return false;

    // Permission filter
    if (permissionFilter !== "all" && !token.permissions.includes(permissionFilter)) {
      return false;
    }

    return true;
  });

  if (isLoading) return <TokenListSkeleton />;

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex gap-4 items-center">
        <Input
          placeholder="Search tokens..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as TokenFilter)}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="revoked">Revoked</SelectItem>
          </SelectContent>
        </Select>
        <Select value={permissionFilter} onValueChange={(v) => setPermissionFilter(v as PermissionFilter)}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Perms</SelectItem>
            <SelectItem value="READ">READ</SelectItem>
            <SelectItem value="WRITE">WRITE</SelectItem>
            <SelectItem value="ADMIN">ADMIN</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Empty state */}
      {!filteredTokens?.length ? (
        <Card className="p-8 text-center">
          <Key className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <h3 className="font-medium mb-2">
            {tokens?.tokens?.length ? "No matching tokens" : "No API Tokens"}
          </h3>
          <p className="text-sm text-muted-foreground mb-4">
            {tokens?.tokens?.length
              ? "Try adjusting your filters"
              : "Create a token to use the CLI or API"}
          </p>
          {!tokens?.tokens?.length && <CreateTokenDialog />}
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0 divide-y">
            {filteredTokens.map((token) => (
              <TokenRow key={token.id} token={token} />
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function TokenRow({ token }: { token: ApiToken }) {
  const queryClient = useQueryClient();
  const rotateMutation = useMutation({
    mutationFn: () =>
      fetch(`/api/tokens/${token.id}/rotate`, { method: "POST" }).then((r) => r.json()),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["api-tokens"] });
      // Show the new token in a modal
      setNewToken(data.token);
      setShowNewTokenModal(true);
    },
  });

  const [showNewTokenModal, setShowNewTokenModal] = useState(false);
  const [newToken, setNewToken] = useState<string | null>(null);

  return (
    <div className="flex items-center justify-between p-4">
      <div className="flex items-center gap-4">
        <div className="p-2 rounded-lg bg-muted">
          <Key className="h-4 w-4" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <p className="font-medium">{token.name}</p>
            {/* Status badges */}
            {token.isRevoked && (
              <Badge variant="destructive" className="text-xs">
                Revoked
              </Badge>
            )}
            {token.isExpired && !token.isRevoked && (
              <Badge variant="secondary" className="text-xs">
                Expired
              </Badge>
            )}
            {!token.expiresAt && !token.isRevoked && (
              <Badge variant="outline" className="text-xs text-yellow-600">
                Never expires
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <code className="text-xs bg-muted px-1 rounded">
              {token.tokenPrefix}***
            </code>
            <span>·</span>
            {/* Permission badges */}
            {token.permissions.map((perm) => (
              <Badge
                key={perm}
                variant={perm === "ADMIN" ? "default" : "outline"}
                className="text-xs"
              >
                {perm}
              </Badge>
            ))}
            <span>·</span>
            {/* Scope badge */}
            <Badge variant="outline" className="text-xs">
              {token.scopeType === "ALL"
                ? "All Resources"
                : `${token.scopeType}: ${token.scopeName || token.scopeId}`}
            </Badge>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="text-right text-sm">
          {token.lastUsedAt ? (
            <p className="text-muted-foreground flex items-center gap-1">
              <Clock className="h-3 w-3" />
              Last used {formatRelative(token.lastUsedAt)}
            </p>
          ) : (
            <p className="text-muted-foreground">Never used</p>
          )}
          {token.expiresAt && (
            <p
              className={cn(
                token.isExpired ? "text-destructive" : "text-muted-foreground"
              )}
            >
              {token.isExpired
                ? "Expired"
                : `Expires ${formatRelative(token.expiresAt)}`}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Used {token.usageCount} times
          </p>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() => rotateMutation.mutate()}
              disabled={token.isRevoked}
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Rotate Token
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => revokeToken(token.id)}
              disabled={token.isRevoked}
              className="text-destructive"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Revoke Token
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* New token modal after rotation */}
      <NewTokenModal
        open={showNewTokenModal}
        onClose={() => setShowNewTokenModal(false)}
        token={newToken}
      />
    </div>
  );
}
```

### 9.4 Copy-Once Token Modal

**Critical UX**: Token is shown exactly once. User must copy it before closing.

```tsx
// components/tokens/new-token-modal.tsx

import { useState, useEffect } from "react";
import { Check, Copy, AlertTriangle } from "lucide-react";

interface NewTokenModalProps {
  open: boolean;
  onClose: () => void;
  token: string | null;
  tokenName?: string;
}

export function NewTokenModal({ open, onClose, token, tokenName }: NewTokenModalProps) {
  const [copied, setCopied] = useState(false);
  const [canClose, setCanClose] = useState(false);

  // Reset state when modal opens
  useEffect(() => {
    if (open) {
      setCopied(false);
      setCanClose(false);
    }
  }, [open]);

  // Enable close button after copy
  useEffect(() => {
    if (copied) {
      setCanClose(true);
    }
  }, [copied]);

  const handleCopy = async () => {
    if (!token) return;
    await navigator.clipboard.writeText(token);
    setCopied(true);
    toast.success("Token copied to clipboard!");
  };

  // Prevent accidental close
  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen && !canClose) {
      toast.error("Please copy the token first!");
      return;
    }
    if (!isOpen) {
      onClose();
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[500px]" hideCloseButton={!canClose}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Key className="h-5 w-5" />
            {tokenName ? `Token Created: ${tokenName}` : "Your API Token"}
          </DialogTitle>
          <DialogDescription>
            This token will only be shown <strong>once</strong>. Copy it now!
          </DialogDescription>
        </DialogHeader>

        <div className="py-4 space-y-4">
          {/* Warning banner */}
          <Alert variant="warning">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Save this token</AlertTitle>
            <AlertDescription>
              You won't be able to see this token again. If you lose it, you'll need to
              create a new one.
            </AlertDescription>
          </Alert>

          {/* Token display */}
          <div className="relative group">
            <div className="flex items-center gap-2 p-3 bg-muted rounded-lg font-mono text-sm break-all">
              <code className="flex-1">{token}</code>
              <Button
                variant={copied ? "default" : "outline"}
                size="sm"
                onClick={handleCopy}
                className="shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 mr-1" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 mr-1" />
                    Copy
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Usage hint */}
          <div className="text-sm text-muted-foreground bg-muted/50 p-3 rounded-lg">
            <p className="font-medium mb-1">Quick start:</p>
            <code className="text-xs bg-background px-2 py-1 rounded block">
              keyvault login
              <br />
              # Paste your token when prompted
            </code>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant={canClose ? "default" : "outline"}
            onClick={() => canClose && onClose()}
            disabled={!canClose}
          >
            {canClose ? "Done" : "Copy token first"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

**Token Visibility Rules**:
- Token shown exactly **once** at creation/rotation
- Never stored in localStorage or sessionStorage
- Never logged to console in production
- Modal blocks close until token is copied
- Token masked in token list: `kv_abc12***`

### 9.5 Re-Authentication for Sensitive Operations

Token operations (create, rotate, revoke) require password confirmation to prevent unauthorized actions if session is hijacked.

**Operations Requiring Re-Auth**:
- `POST /api/tokens` (create)
- `POST /api/tokens/:id/rotate`
- `DELETE /api/tokens/:id` (revoke)

**Implementation**:

```tsx
// components/tokens/re-auth-modal.tsx

interface ReAuthModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (passwordHash: string) => void;
  action: "create" | "rotate" | "revoke";
}

export function ReAuthModal({ open, onClose, onConfirm, action }: ReAuthModalProps) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const handleConfirm = async () => {
    setIsVerifying(true);
    setError(null);

    try {
      // Hash password client-side (same as vault unlock)
      const passwordHash = await hashPassword(password);

      // Verify password is correct by attempting to decrypt vault key
      const isValid = await verifyPassword(passwordHash);

      if (!isValid) {
        setError("Incorrect password");
        setIsVerifying(false);
        return;
      }

      onConfirm(passwordHash);
    } catch {
      setError("Verification failed");
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            Confirm Your Identity
          </DialogTitle>
          <DialogDescription>
            Enter your master password to {action} this token.
          </DialogDescription>
        </DialogHeader>

        <div className="py-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="password">Master Password</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your master password"
              autoFocus
            />
            {error && (
              <p className="text-sm text-destructive">{error}</p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!password || isVerifying}
          >
            {isVerifying ? "Verifying..." : "Confirm"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

**API Header**:
```typescript
// Include in token mutation requests
headers: {
  "X-Confirm-Password": passwordHash, // SHA-256 of master password
}

// Backend verification
export async function verifyReAuthHeader(
  request: NextRequest,
  userId: string
): Promise<boolean> {
  const passwordHash = request.headers.get("X-Confirm-Password");
  if (!passwordHash) return false;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { wrappedVaultKey: true, kdfSalt: true },
  });

  if (!user) return false;

  // Verify by attempting to derive KEK and check it can unwrap vault key
  // (Implementation matches vault unlock verification)
  return verifyPasswordHash(passwordHash, user.kdfSalt);
}
```

**Security Rationale**:
- Prevents token operations if attacker has session cookie but not password
- Uses same password verification as vault unlock
- No additional server-side password storage needed
- Rate limited to prevent brute force

---

## 10. Security Considerations

### 10.1 Token Security

| Risk | Mitigation |
|------|------------|
| Token theft | Tokens are hashed (SHA-256) before storage; originals never stored |
| Token reuse | Tokens can be scoped to specific resources; expiration enforced |
| Token enumeration | Token prefix is only 8 chars; full token required for auth |
| Brute force | Rate limiting on token auth; IP tracking for anomaly detection |

### 10.2 Local Storage Security

| Risk | Mitigation |
|------|------------|
| Vault key theft | Vault key encrypted with machine-specific key |
| Config file exposure | API token stored in user home dir with 0600 permissions |
| Shoulder surfing | Master password not echoed; token shown only once |

### 10.3 Network Security

| Risk | Mitigation |
|------|------------|
| MITM | HTTPS required; certificate pinning optional |
| Token interception | Tokens sent only in Authorization header |
| API abuse | Rate limiting; token usage tracking |

### 10.4 Crypto Implementation

**CRITICAL**: The CLI crypto implementation MUST exactly match the web implementation:

| Parameter | Value | Source |
|-----------|-------|--------|
| KDF Algorithm | PBKDF2-HMAC-SHA256 | `public/kdf.worker.ts:159` |
| KDF Iterations | 600,000 | `public/kdf.worker.ts:160` |
| KDF Salt Size | 16 bytes | `public/kdf.worker.ts:143` |
| Vault Key Size | 32 bytes (256-bit) | `public/kdf.worker.ts:144` |
| Encryption | AES-256-GCM | `lib/secrets/crypto.ts:60` |
| IV Size | 12 bytes | `lib/secrets/crypto.ts:43` |
| AAD Format (vault) | `user:{userId}` | `public/kdf.worker.ts:171` |
| AAD Format (project) | `user:{userId}\|project:{projectId}` | `lib/projects/crypto.ts:55` |
| AAD Format (secret) | `org:{orgId}:project:{projectId}:env:{envId}:secret:{secretId}` | `lib/secrets/crypto.ts:55-56` |

---

## 11. Rate Limiting

### 11.1 Overview

Rate limiting protects the API from abuse and ensures fair usage across all users. We use **Upstash Redis** for distributed rate limiting.

### 11.2 Rate Limit Tiers

| Endpoint Category | Free Plan | Pro Plan | Team Plan | Enterprise |
|-------------------|-----------|----------|-----------|------------|
| Token Auth (per token) | 100/min | 500/min | 1000/min | Custom |
| Secret Pull (per project) | 60/min | 300/min | 600/min | Custom |
| Secret Push (per project) | 30/min | 100/min | 200/min | Custom |
| Token Creation (per user) | 5/hour | 20/hour | 50/hour | Custom |

### 11.3 Implementation

```typescript
// lib/rate-limit.ts
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

// Sliding window rate limiter
export const tokenAuthLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(100, "1 m"), // Free tier default
  analytics: true,
  prefix: "ratelimit:token-auth",
});

export const secretPullLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(60, "1 m"),
  analytics: true,
  prefix: "ratelimit:secret-pull",
});

export const secretPushLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(30, "1 m"),
  analytics: true,
  prefix: "ratelimit:secret-push",
});

// Dynamic rate limit based on plan
export async function getRateLimitForUser(
  userId: string,
  operation: "pull" | "push" | "auth"
): Promise<Ratelimit> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { organizations: { include: { organization: true } } },
  });

  const plan = user?.organizations[0]?.organization?.plan || "FREE";
  const limits = RATE_LIMITS[plan][operation];

  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(limits.requests, limits.window),
    analytics: true,
    prefix: `ratelimit:${operation}`,
  });
}
```

### 11.4 Rate Limit Headers

All API responses include rate limit headers:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1702080000
Retry-After: 60  (only on 429 responses)
```

### 11.5 Rate Limit Response

```json
// HTTP 429 Too Many Requests
{
  "error": "rate_limit_exceeded",
  "message": "Rate limit exceeded. Please try again later.",
  "retryAfter": 60,
  "limit": 100,
  "remaining": 0,
  "resetAt": "2025-12-09T00:00:00Z"
}
```

---

## 12. Audit Logging (SOC2)

### 12.1 Overview

All security-relevant actions are logged for SOC2 compliance. Audit logs are immutable and retained for 90 days (configurable per plan).

### 12.2 Token-Related Audit Events

| Action | Description | Data Captured |
|--------|-------------|---------------|
| `token.created` | API token created | tokenId, tokenPrefix, permissions, scope, expiresAt |
| `token.revoked` | API token revoked | tokenId, tokenPrefix, revokedBy, reason |
| `token.rotated` | API token rotated | oldTokenId, newTokenId, tokenPrefix |
| `token.used` | API token used for auth | tokenId, tokenPrefix, endpoint, ip, userAgent |
| `token.expired` | API token expired (cron) | tokenId, tokenPrefix |
| `token.failed_auth` | Invalid token auth attempt | tokenPrefix, ip, userAgent, reason |

### 12.3 CLI-Related Audit Events

| Action | Description | Data Captured |
|--------|-------------|---------------|
| `cli.pull` | Secrets pulled via CLI | projectId, envId, secretCount, source: "cli" |
| `cli.push` | Secrets pushed via CLI | projectId, envId, created, updated, deleted, source: "cli" |
| `cli.login` | CLI login attempt | success, tokenPrefix, ip |
| `cli.vault_unlock` | Vault unlocked in CLI | success, ip, source: "cli" |

### 12.4 Implementation

```typescript
// lib/audit.ts - Add new actions

export const AUDIT_ACTIONS = {
  // ... existing actions ...

  // Token actions
  TOKEN_CREATED: "token.created",
  TOKEN_REVOKED: "token.revoked",
  TOKEN_ROTATED: "token.rotated",
  TOKEN_USED: "token.used",
  TOKEN_EXPIRED: "token.expired",
  TOKEN_FAILED_AUTH: "token.failed_auth",

  // CLI actions
  CLI_PULL: "cli.pull",
  CLI_PUSH: "cli.push",
  CLI_LOGIN: "cli.login",
  CLI_VAULT_UNLOCK: "cli.vault_unlock",
} as const;

// Audit log with source tracking
export async function createAuditLog(params: {
  userId: string;
  organizationId?: string;
  action: string;
  resourceType?: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
  source?: "web" | "cli" | "api";
  ip?: string;
  userAgent?: string;
}) {
  await prisma.auditLog.create({
    data: {
      ...params,
      source: params.source || "web",
      ip: params.ip || null,
      userAgent: params.userAgent || null,
    },
  });
}
```

### 12.5 Audit Log Retention

| Plan | Retention Period |
|------|-----------------|
| Free | 7 days |
| Pro | 30 days |
| Team | 90 days |
| Enterprise | Custom (up to 7 years) |

---

## 13. Plan-Based Restrictions

### 13.1 Token Limits by Plan

| Plan | Max Tokens | Max Scope | Non-Expiring Allowed | Admin Permission |
|------|-----------|-----------|---------------------|------------------|
| Free | 2 | PROJECT | No (max 90 days) | No |
| Pro | 10 | ALL | Yes (with warning) | Yes |
| Team | 50 | ALL | Yes | Yes |
| Team Plus | 100 | ALL | Yes | Yes |
| Enterprise | Unlimited | ALL | Yes | Yes |

### 13.2 Implementation

```typescript
// lib/billing/token-limits.ts

export const TOKEN_LIMITS = {
  FREE: {
    maxTokens: 2,
    maxScope: ["PROJECT", "ENVIRONMENT"] as TokenScopeType[],
    allowNonExpiring: false,
    maxExpirationDays: 90,
    allowAdminPermission: false,
  },
  PRO: {
    maxTokens: 10,
    maxScope: ["ALL", "ORGANIZATION", "PROJECT", "ENVIRONMENT"] as TokenScopeType[],
    allowNonExpiring: true,
    maxExpirationDays: null, // No limit
    allowAdminPermission: true,
  },
  TEAM: {
    maxTokens: 50,
    maxScope: ["ALL", "ORGANIZATION", "PROJECT", "ENVIRONMENT"] as TokenScopeType[],
    allowNonExpiring: true,
    maxExpirationDays: null,
    allowAdminPermission: true,
  },
  TEAM_PLUS: {
    maxTokens: 100,
    maxScope: ["ALL", "ORGANIZATION", "PROJECT", "ENVIRONMENT"] as TokenScopeType[],
    allowNonExpiring: true,
    maxExpirationDays: null,
    allowAdminPermission: true,
  },
  ENTERPRISE: {
    maxTokens: Infinity,
    maxScope: ["ALL", "ORGANIZATION", "PROJECT", "ENVIRONMENT"] as TokenScopeType[],
    allowNonExpiring: true,
    maxExpirationDays: null,
    allowAdminPermission: true,
  },
} as const;

export async function validateTokenCreation(
  userId: string,
  params: CreateTokenParams
): Promise<{ valid: boolean; error?: string }> {
  const user = await getUserWithPlan(userId);
  const limits = TOKEN_LIMITS[user.plan];

  // Check token count
  const existingCount = await prisma.apiToken.count({
    where: { userId, revokedAt: null },
  });

  if (existingCount >= limits.maxTokens) {
    return {
      valid: false,
      error: `Token limit reached (${limits.maxTokens}). Upgrade your plan for more tokens.`,
    };
  }

  // Check scope restriction
  if (!limits.maxScope.includes(params.scopeType)) {
    return {
      valid: false,
      error: `${params.scopeType} scope not available on ${user.plan} plan.`,
    };
  }

  // Check non-expiring restriction
  if (!params.expiresAt && !limits.allowNonExpiring) {
    return {
      valid: false,
      error: `Non-expiring tokens not allowed on ${user.plan} plan. Max expiration: ${limits.maxExpirationDays} days.`,
    };
  }

  // Check admin permission
  if (params.permissions.includes("ADMIN") && !limits.allowAdminPermission) {
    return {
      valid: false,
      error: `ADMIN permission not available on ${user.plan} plan.`,
    };
  }

  return { valid: true };
}
```

### 13.3 Non-Expiring Token Guardrails

For paid plans that allow non-expiring tokens:

1. **Warning on Creation**: Display prominent warning about security implications
2. **Quarterly Review Reminder**: Email reminder to review non-expiring tokens every 90 days
3. **Activity Monitoring**: Flag non-expiring tokens unused for 30+ days
4. **Audit Trail**: All non-expiring token actions logged prominently

```typescript
// Create token with non-expiring warning
if (!expiresAt) {
  await sendEmail({
    to: user.email,
    template: "non-expiring-token-warning",
    data: {
      tokenName: params.name,
      tokenPrefix: tokenPrefix,
      recommendation: "We recommend setting an expiration for better security.",
    },
  });
}
```

---

## 14. Error Handling

### 14.1 Standardized Error Format

All API errors follow a consistent format:

```typescript
interface ApiError {
  error: string;           // Machine-readable error code (snake_case)
  message: string;         // Human-readable message
  status: number;          // HTTP status code
  details?: {              // Additional context (optional)
    field?: string;        // Field that caused the error
    reason?: string;       // Specific reason
    suggestion?: string;   // How to fix
  };
  requestId?: string;      // For support debugging
}
```

### 14.2 Error Codes

| Code | Status | Description |
|------|--------|-------------|
| `unauthorized` | 401 | Missing or invalid authentication |
| `token_invalid` | 401 | API token is invalid or malformed |
| `token_expired` | 401 | API token has expired |
| `token_revoked` | 401 | API token has been revoked |
| `forbidden` | 403 | Token lacks required permission |
| `scope_denied` | 403 | Resource outside token's scope |
| `not_found` | 404 | Resource not found |
| `validation_error` | 400 | Request validation failed |
| `rate_limit_exceeded` | 429 | Rate limit exceeded |
| `conflict` | 409 | Resource conflict (e.g., secret modified) |
| `plan_limit_exceeded` | 402 | Plan limit reached |
| `internal_error` | 500 | Internal server error |

### 14.3 Error Response Examples

```json
// 401 - Invalid Token
{
  "error": "token_invalid",
  "message": "The provided API token is invalid.",
  "status": 401,
  "details": {
    "suggestion": "Generate a new token at https://keyvault.sh/dashboard/settings/tokens"
  }
}

// 403 - Scope Denied
{
  "error": "scope_denied",
  "message": "This token doesn't have access to the requested project.",
  "status": 403,
  "details": {
    "tokenScope": "PROJECT",
    "tokenScopeId": "clproject123",
    "requestedResource": "clproject456",
    "suggestion": "Create a token with broader scope or access to this specific project."
  }
}

// 409 - Conflict
{
  "error": "conflict",
  "message": "The secret 'DATABASE_URL' was modified since your last pull.",
  "status": 409,
  "details": {
    "key": "DATABASE_URL",
    "localVersion": "2025-12-08T10:00:00Z",
    "remoteVersion": "2025-12-08T11:00:00Z",
    "suggestion": "Run 'keyvault pull' to get the latest version, or use '--force' to overwrite."
  }
}
```

### 14.4 CLI Error Display

```typescript
// lib/output.ts

export function displayError(error: ApiError) {
  console.error(chalk.red(`\n✗ Error: ${error.message}\n`));

  if (error.details?.suggestion) {
    console.error(chalk.yellow(`  Suggestion: ${error.details.suggestion}\n`));
  }

  if (error.requestId) {
    console.error(chalk.gray(`  Request ID: ${error.requestId}`));
    console.error(chalk.gray(`  For support: https://keyvault.sh/support?ref=${error.requestId}\n`));
  }
}
```

---

## 15. Telemetry

### 15.1 Policy

Telemetry is **opt-in** and **anonymous**. No secrets, token values, or personally identifiable information is collected.

### 15.2 What We Collect (Opt-In)

| Data Point | Purpose | Example |
|------------|---------|---------|
| CLI version | Track adoption | `1.0.0` |
| Command used | Feature usage | `pull`, `push`, `run` |
| Execution time | Performance monitoring | `1234ms` |
| OS/Platform | Compatibility | `darwin-arm64` |
| Node version | Compatibility | `20.10.0` |
| Error type (not message) | Bug tracking | `auth_failed` |
| Success/Failure | Reliability metrics | `true` |

### 15.3 What We Never Collect

- API tokens or credentials
- Secret keys or values
- File paths or contents
- IP addresses
- User identifiers
- Organization or project names

### 15.4 Implementation

```typescript
// lib/telemetry.ts

const TELEMETRY_ENDPOINT = "https://telemetry.keyvault.sh/v1/events";

export async function trackEvent(event: {
  command: string;
  duration?: number;
  success: boolean;
  errorType?: string;
}) {
  const config = getConfig();

  // Respect opt-out
  if (config.telemetry === false) {
    return;
  }

  // Check environment variable opt-out
  if (process.env.KEYVAULT_TELEMETRY === "0" || process.env.DO_NOT_TRACK === "1") {
    return;
  }

  try {
    await fetch(TELEMETRY_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cliVersion: CLI_VERSION,
        command: event.command,
        duration: event.duration,
        success: event.success,
        errorType: event.errorType,
        os: `${process.platform}-${process.arch}`,
        nodeVersion: process.version,
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(1000), // Don't block on telemetry
    });
  } catch {
    // Silently ignore telemetry failures
  }
}
```

### 15.5 Opt-Out Methods

1. **Config file**: `~/.keyvault/config.json` → `"telemetry": false`
2. **Environment variable**: `KEYVAULT_TELEMETRY=0`
3. **Standard env**: `DO_NOT_TRACK=1`
4. **CLI command**: `keyvault config set telemetry false`

### 15.6 First-Run Prompt

On first CLI run, prompt user:

```
? Help improve KeyVault CLI by sending anonymous usage data? (y/N)

  We collect:
  - Command names (pull, push, run)
  - Timing and success/failure
  - OS and Node version

  We never collect:
  - Secrets, tokens, or credentials
  - File contents or paths
  - Personal information

  You can change this anytime with: keyvault config set telemetry false
```

---

## 16. Housekeeping & Cron Jobs

### 16.1 Overview

Background jobs handle cleanup and maintenance tasks. These run via cron or serverless functions.

### 16.2 Token Expiration Job

**Schedule**: Every hour

```typescript
// jobs/expire-tokens.ts

export async function expireTokens() {
  const expiredTokens = await prisma.apiToken.findMany({
    where: {
      expiresAt: { lte: new Date() },
      revokedAt: null, // Not already revoked
    },
    select: { id: true, userId: true, tokenPrefix: true },
  });

  for (const token of expiredTokens) {
    // Soft-delete (keep for audit)
    await prisma.apiToken.update({
      where: { id: token.id },
      data: { revokedAt: new Date() },
    });

    // Audit log
    await createAuditLog({
      userId: token.userId,
      action: AUDIT_ACTIONS.TOKEN_EXPIRED,
      resourceType: "api_token",
      resourceId: token.id,
      metadata: { tokenPrefix: token.tokenPrefix, reason: "expired" },
      source: "system",
    });
  }

  return { expired: expiredTokens.length };
}
```

### 16.3 Audit Log Cleanup Job

**Schedule**: Daily at 2 AM UTC

```typescript
// jobs/cleanup-audit-logs.ts

export async function cleanupAuditLogs() {
  const retentionDays = {
    FREE: 7,
    PRO: 30,
    TEAM: 90,
    TEAM_PLUS: 90,
    ENTERPRISE: 2555, // 7 years
  };

  // Get all organizations and their plans
  const orgs = await prisma.organization.findMany({
    select: { id: true, plan: true },
  });

  let totalDeleted = 0;

  for (const org of orgs) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays[org.plan]);

    const result = await prisma.auditLog.deleteMany({
      where: {
        organizationId: org.id,
        createdAt: { lt: cutoffDate },
      },
    });

    totalDeleted += result.count;
  }

  return { deleted: totalDeleted };
}
```

### 16.4 Inactive Token Warning Job

**Schedule**: Weekly (Mondays at 9 AM UTC)

```typescript
// jobs/warn-inactive-tokens.ts

export async function warnInactiveTokens() {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  // Find non-expiring tokens unused for 30+ days
  const inactiveTokens = await prisma.apiToken.findMany({
    where: {
      revokedAt: null,
      expiresAt: null, // Non-expiring only
      OR: [
        { lastUsedAt: null, createdAt: { lt: thirtyDaysAgo } },
        { lastUsedAt: { lt: thirtyDaysAgo } },
      ],
    },
    include: { user: true },
  });

  // Group by user
  const byUser = groupBy(inactiveTokens, "userId");

  for (const [userId, tokens] of Object.entries(byUser)) {
    const user = tokens[0].user;

    await sendEmail({
      to: user.email,
      template: "inactive-tokens-warning",
      data: {
        tokens: tokens.map(t => ({
          name: t.name,
          prefix: t.tokenPrefix,
          lastUsed: t.lastUsedAt || "Never",
          createdAt: t.createdAt,
        })),
        reviewUrl: "https://keyvault.sh/dashboard/settings/tokens",
      },
    });
  }

  return { warned: inactiveTokens.length };
}
```

### 16.5 Cron Configuration

```typescript
// vercel.json or similar
{
  "crons": [
    {
      "path": "/api/cron/expire-tokens",
      "schedule": "0 * * * *"  // Every hour
    },
    {
      "path": "/api/cron/cleanup-audit-logs",
      "schedule": "0 2 * * *"  // Daily at 2 AM
    },
    {
      "path": "/api/cron/warn-inactive-tokens",
      "schedule": "0 9 * * 1"  // Mondays at 9 AM
    }
  ]
}
```

---

## 17. Documentation

### 17.1 Documentation Structure

```
docs/
├── cli/
│   ├── getting-started.md      # Quick start guide
│   ├── installation.md         # Install methods
│   ├── authentication.md       # Token setup, vault unlock
│   ├── commands/
│   │   ├── login.md
│   │   ├── unlock.md
│   │   ├── init.md
│   │   ├── pull.md
│   │   ├── push.md
│   │   ├── run.md
│   │   ├── diff.md
│   │   ├── list.md
│   │   └── switch.md
│   ├── configuration.md        # Config files, env vars
│   ├── conflicts.md            # Conflict resolution
│   └── troubleshooting.md      # Common issues
│
├── api/
│   ├── authentication.md       # Token auth
│   ├── rate-limits.md          # Rate limiting
│   ├── errors.md               # Error codes
│   └── endpoints/
│       ├── tokens.md
│       ├── projects.md
│       ├── secrets.md
│       └── user.md
│
└── guides/
    ├── local-development.md    # Full local dev workflow
    ├── team-setup.md           # Team CLI setup
    └── security-best-practices.md
```

### 17.2 Getting Started Guide

```markdown
# Getting Started with KeyVault CLI

## Installation

\`\`\`bash
npm install -g @keyvault/cli
# or
yarn global add @keyvault/cli
# or
pnpm add -g @keyvault/cli
\`\`\`

## Quick Setup

### 1. Create an API Token

1. Go to [KeyVault Dashboard](https://keyvault.sh/dashboard/settings/tokens)
2. Click "Create Token"
3. Name it (e.g., "MacBook CLI")
4. Select permissions: READ, WRITE
5. Set scope to your project
6. Copy the token (shown only once!)

### 2. Login to CLI

\`\`\`bash
keyvault login
# Paste your token when prompted
\`\`\`

### 3. Unlock Your Vault

\`\`\`bash
keyvault unlock
# Enter your master password
\`\`\`

### 4. Initialize Your Project

\`\`\`bash
cd your-project
keyvault init
# Follow the prompts to select org/project/environment
\`\`\`

### 5. Pull Secrets

\`\`\`bash
keyvault pull
# Secrets are now in your .env file!
\`\`\`

### 6. Run Your App

\`\`\`bash
keyvault run npm start
# Or: kv run npm start (short alias)
\`\`\`
```

### 17.3 Troubleshooting Guide

| Issue | Cause | Solution |
|-------|-------|----------|
| "Not logged in" | Missing token | Run `keyvault login` |
| "Vault locked" | Session expired | Run `keyvault unlock` |
| "Token expired" | Token past expiration | Create new token in dashboard |
| "Scope denied" | Token scope too narrow | Create token with broader scope |
| "Decryption failed" | Wrong password or corrupted | Verify password, re-unlock |
| "Conflict detected" | Remote changed since pull | Run `keyvault pull` first |

---

## 18. Implementation Plan

### Phase 1: API Token System (Day 1 - Dec 9)

**Backend Tasks**:

1. **Add Prisma schema** (`prisma/schema.prisma`)
   - Add `ApiToken` model with all fields
   - Add relation to `User` model
   - Run `npx prisma migrate dev --name add_api_tokens`

2. **Create token utilities** (`lib/auth/token-utils.ts`)
   - `generateToken()`: Generate `kv_` prefixed token
   - `hashToken()`: SHA-256 hash for storage
   - `validateToken()`: Check expiration and revocation

3. **Create token auth middleware** (`lib/auth/token-auth.ts`)
   - `authenticateToken()`: Validate Bearer token
   - `checkTokenPermission()`: Check scope and permissions
   - Update usage stats on each auth

4. **Create token API routes**:
   - `POST /api/tokens` - Create token
   - `GET /api/tokens` - List tokens
   - `DELETE /api/tokens/[tokenId]` - Revoke token

5. **Add audit logging**:
   - Add `TOKEN_CREATED`, `TOKEN_REVOKED` to `AUDIT_ACTIONS`
   - Log token creation and revocation

**Frontend Tasks**:

6. **Create tokens settings page** (`app/(dashboard)/dashboard/settings/tokens/page.tsx`)

7. **Create token components**:
   - `CreateTokenDialog` - Token creation form
   - `TokenList` - List of tokens with actions
   - `TokenRow` - Individual token display

8. **Add settings navigation**:
   - Add "API Tokens" to settings sidebar

### Phase 2: CLI API Endpoints (Day 1-2 - Dec 9-10)

1. **Create CLI API routes**:
   - `GET /api/cli/user` - Get user info for vault unlock
   - `GET /api/cli/projects` - List accessible projects
   - `GET /api/cli/secrets` - Fetch encrypted secrets
   - `POST /api/cli/secrets/push` - Push secrets with conflict detection

2. **Add token auth to CLI routes**:
   - Apply `authenticateToken` middleware
   - Check permissions for each operation

### Phase 3: CLI Core (Day 2-3 - Dec 10-11)

1. **Initialize npm package**:
   - Create `packages/cli/` directory
   - Set up `package.json`, `tsconfig.json`
   - Configure tsup for building

2. **Implement core modules**:
   - `lib/api.ts` - HTTP client
   - `lib/config.ts` - Config file management
   - `lib/crypto.ts` - Key derivation and encryption
   - `lib/env-parser.ts` - .env file parsing
   - `lib/vault-session.ts` - Local vault caching
   - `lib/prompts.ts` - Interactive prompts
   - `lib/output.ts` - Console output helpers

3. **Implement commands**:
   - `keyvault login`
   - `keyvault logout`
   - `keyvault unlock`
   - `keyvault lock`
   - `keyvault init`
   - `keyvault pull`
   - `keyvault push`
   - `keyvault run`
   - `keyvault diff`
   - `keyvault list`
   - `keyvault switch`

4. **Add CLI binary**:
   - Create `bin/keyvault.js` entry point
   - Register both `keyvault` and `kv` commands

### Phase 4: Testing & Polish (Day 3 - Dec 11)

1. **Manual testing**:
   - Test all commands
   - Test conflict detection
   - Test error handling
   - Test on macOS/Linux/Windows

2. **Documentation**:
   - Write README.md
   - Add --help text to all commands
   - Create usage examples

3. **npm publish**:
   - Create npm account/org
   - Publish to npm as `@keyvault/cli`
   - Verify installation works

---

## 12. Non-Goals (Out of Scope for v1.0)

| Feature | Reason | Future Version |
|---------|--------|----------------|
| CI/CD integration | Focus on local dev first | v1.1 |
| Offline mode | Requires local encryption cache | v1.2 |
| Watch mode | Nice-to-have, not essential | v1.1 |
| Secret versioning | Requires backend changes | v2.0 |
| Multiple accounts | Complexity; single account first | v1.2 |
| GUI installer | npm is sufficient | v2.0 |

---

## 13. Success Metrics

### 13.1 Quantitative

| Metric | Target | Measurement |
|--------|--------|-------------|
| npm downloads (Week 1) | 100+ | npm stats |
| Active CLI users | 50+ | Token usage tracking |
| Pull latency | < 3 seconds | CLI timing |
| Push latency | < 5 seconds | CLI timing |
| Error rate | < 1% | Error logging |

### 13.2 Qualitative

- [ ] Developers can set up CLI in < 5 minutes
- [ ] Pull/push workflow feels intuitive
- [ ] Conflict detection prevents data loss
- [ ] Token management UI is easy to use

---

## 14. Open Questions

### Resolved

1. **Q**: TypeScript or Go for CLI?
   **A**: TypeScript - easier maintenance, npm native, sufficient performance

2. **Q**: How to handle encryption in CLI?
   **A**: Node.js `crypto` module with PBKDF2/AES-GCM matching web implementation

3. **Q**: Where to store tokens?
   **A**: `~/.keyvault/config.json` with 0600 permissions

### Still Open

1. **Q**: Should we support multiple profiles (different accounts)?
   **A**: Defer to v1.2

2. **Q**: Should `keyvault run` support shell expansion?
   **A**: Start simple, add if requested

3. **Q**: Should we add `keyvault generate` for creating secrets from CLI?
   **A**: Nice-to-have for v1.1

---

## Appendix A: File References

| Topic | File Path | Key Lines |
|-------|-----------|-----------|
| KDF Implementation | `public/kdf.worker.ts` | 136-241 (deriveAndWrap) |
| Project Key Wrapping | `lib/projects/crypto.ts` | 28-67 (generateProjectVaultKey) |
| Secret Encryption | `lib/secrets/crypto.ts` | 32-70 (encryptSecret) |
| Secret Decryption | `lib/secrets/crypto.ts` | 82-120 (decryptSecret) |
| .env Parsing | `lib/secrets/env-parser.ts` | 41-125 (parseEnvFile) |
| RBAC Checks | `lib/rbac.ts` | 265-271 (canAccessProject) |
| Token Auth Pattern | `lib/auth.ts` | 9-87 (Better Auth config) |
| API Route Pattern | `app/api/secrets/route.ts` | 31-187 (GET handler) |
| Settings UI Pattern | `app/(dashboard)/dashboard/settings/account/page.tsx` | 73-570 |
| Dialog Pattern | `app/(dashboard)/dashboard/settings/account/page.tsx` | 354-399 |
| Audit Logging | `lib/audit.ts` | 76-89 (createAuditLog) |

---

## Appendix B: Existing Code Patterns to Follow

### API Route Pattern

```typescript
// Always use this pattern for API routes
export async function GET(request: NextRequest) {
  // 1. Auth check
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // 2. Parse params
    const { searchParams } = new URL(request.url);

    // 3. Validate with Zod
    const validation = schema.safeParse(data);
    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.format() },
        { status: 400 }
      );
    }

    // 4. Permission check
    const hasAccess = await canAccessProject(session.user.id, projectId);
    if (!hasAccess) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // 5. Business logic
    const result = await prisma.xxx.findMany({ ... });

    // 6. Audit log (for write operations)
    await createAuditLog({ ... });

    // 7. Return response
    return NextResponse.json({ ... });

  } catch (error) {
    console.error("Error:", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
```

### React Query Pattern

```typescript
// Always use this pattern for data fetching
const { data, isLoading, error } = useQuery({
  queryKey: ['unique-key', params],
  queryFn: async () => {
    const res = await fetch(`/api/xxx`);
    if (!res.ok) throw new Error('Failed');
    return res.json();
  }
});

// And this for mutations
const mutation = useMutation({
  mutationFn: async (data) => {
    const res = await fetch('/api/xxx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error('Failed');
    return res.json();
  },
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ['unique-key'] });
    toast.success('Success!');
  },
  onError: (error) => {
    toast.error(error.message);
  }
});
```

---

*Document End*
