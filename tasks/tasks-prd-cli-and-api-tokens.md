# Tasks: CLI Tool & API Token System

> **PRD Reference:** `/tasks/prd-cli-and-api-tokens.md`
> **Status:** Web App Complete, CLI Package Complete
> **Last Updated:** December 8, 2025

---

## Executive Summary

### Phase 1: Web Application (COMPLETE)
All backend APIs, frontend UI, authentication, rate limiting, audit logging, and cron jobs are fully implemented and production-ready.

### Phase 2: CLI Package (COMPLETE)
The `keyvault-cli/` package is fully implemented with all commands working. Unit tests and npm publish are pending.

---

## Relevant Files (Implemented)

### Database & Schema
- `prisma/schema.prisma` - ApiToken model, TokenPermission, TokenScopeType, TokenSource, AuditSource enums
- `prisma/migrations/20251208*` - Token-related migrations

### Token Utilities & Auth
- `lib/crypto/tokens.ts` - Token generation (kv_ prefix), SHA-256 hashing, constant-time verification
- `lib/auth/token-auth.ts` - Bearer token authentication middleware
- `lib/auth/token-permissions.ts` - Permission/scope checking, TokenPermissionError class

### API Routes - Token Management
- `app/api/tokens/route.ts` - GET (list), POST (create)
- `app/api/tokens/[tokenId]/route.ts` - DELETE (revoke)
- `app/api/tokens/[tokenId]/rotate/route.ts` - POST (rotate)
- `app/api/tokens/[tokenId]/restore/route.ts` - PATCH (restore revoked)

### API Routes - CLI Endpoints
- `app/api/cli/user/route.ts` - GET user info + vault unlock data
- `app/api/cli/projects/route.ts` - GET accessible projects
- `app/api/cli/secrets/route.ts` - GET encrypted secrets
- `app/api/cli/secrets/push/route.ts` - POST push with conflict detection

### Frontend Components
- `app/(dashboard)/dashboard/tokens/page.tsx` - Token management page
- `components/tokens/create-token-dialog.tsx` - Token creation with plan limits
- `components/tokens/token-list.tsx` - Filterable token list with tabs
- `components/tokens/token-row.tsx` - Token display with actions
- `components/tokens/scope-selector.tsx` - Cascading org/project/env selector
- `components/tokens/new-token-modal.tsx` - Copy-once token display

### Hooks
- `hooks/use-tokens.ts` - CRUD operations with TanStack Query

### Billing & Limits
- `lib/billing/token-limits.ts` - Plan-based token limits and validation
- `lib/billing/limits.ts` - Token limit integration

### Rate Limiting
- `lib/rate-limit.ts` - Upstash Redis rate limiting with plan-based limits

### Audit Logging
- `lib/audit.ts` - TOKEN_* and CLI_* audit actions with helpers

### Cron Jobs
- `app/api/cron/expire-tokens/route.ts` - Hourly token expiration
- `app/api/cron/warn-inactive-tokens/route.ts` - Weekly inactive warnings
- `vercel.json` - Cron configuration

### CLI Package (`keyvault-cli/`)
- `package.json` - Package config with `@keyvault/cli` name
- `tsconfig.json` - TypeScript config targeting Node18+
- `tsup.config.ts` - Build configuration
- `src/bin/keyvault.ts` - CLI entry point with Commander
- `src/index.ts` - Library exports
- `src/types/index.ts` - TypeScript type definitions

#### CLI Commands
- `src/commands/login.ts` - Token authentication
- `src/commands/logout.ts` - Clear credentials
- `src/commands/unlock.ts` - Vault unlock with PBKDF2
- `src/commands/lock.ts` - Clear vault session
- `src/commands/init.ts` - Project initialization
- `src/commands/list.ts` - List projects/environments
- `src/commands/pull.ts` - Fetch and decrypt secrets
- `src/commands/push.ts` - Encrypt and push secrets
- `src/commands/run.ts` - Run command with secrets

#### CLI Libraries
- `src/lib/config.ts` - ~/.keyvault/config.json management
- `src/lib/api.ts` - HTTP client with auth
- `src/lib/crypto.ts` - AES-256-GCM, PBKDF2 (matches web)
- `src/lib/vault-session.ts` - 24hr session caching
- `src/lib/project-config.ts` - .keyvault.json management
- `src/lib/env-parser.ts` - .env file parsing
- `src/lib/output.ts` - chalk/ora formatting

---

## Phase 1: Web Application Tasks (COMPLETE)

- [x] **1.0 Database Schema & Migration** - All enums and ApiToken model implemented
- [x] **2.0 Token Utilities & Crypto** - Generation, hashing, verification with security best practices
- [x] **3.0 Token Auth Middleware** - Full authentication with usage tracking
- [x] **4.0 Token Management APIs** - Create, list, revoke, rotate, restore endpoints
- [x] **5.0 CLI API Endpoints** - User info, projects, secrets pull/push
- [x] **6.0 Frontend Token UI** - Complete management interface with all components
- [x] **7.0 Plan-Based Limits** - Validation system with per-plan restrictions
- [x] **8.0 Rate Limiting** - Upstash Redis with plan-based limits
- [x] **9.0 Audit Logging** - All TOKEN_* and CLI_* actions with helpers
- [x] **10.0 Cron Jobs** - Token expiration and inactive warnings

---

## Phase 2: CLI Package Tasks (COMPLETE)

### 11.0 CLI Package Setup & Structure ✅
- [x] 11.1 Create `keyvault-cli/package.json` with name `@keyvault/cli`, bin entries for `keyvault` and `kv`
- [x] 11.2 Set up TypeScript with `tsconfig.json` targeting ES2022, Node18+
- [x] 11.3 Install core dependencies: `commander@12`, `inquirer@10`, `ora@8`, `chalk@5`, `conf@13`, `dotenv@16`
- [x] 11.4 Create directory structure: `src/commands/`, `src/lib/`, `src/types/`, `bin/`
- [x] 11.5 Create `src/bin/keyvault.ts` entry point
- [x] 11.6 Create `src/index.ts` with Commander program setup
- [x] 11.7 Add build script using `tsup` for ESM output
- [x] 11.8 Verify `bun link` works for local development

### 12.0 CLI Configuration & API Client ✅
- [x] 12.1 Create `src/lib/config.ts` for `~/.keyvault/config.json` management
- [x] 12.2 Implement config schema: apiToken, apiUrl, defaultOrganizationId, user info
- [x] 12.3 Create `src/lib/api.ts` HTTP client with Bearer token auth
- [x] 12.4 Add User-Agent header: `keyvault-cli/{version}` for source detection
- [x] 12.5 Implement error handling for 401 (expired/revoked), 429 (rate limited), 403 (scope denied)
- [x] 12.6 Add retry logic with exponential backoff for network errors
- [x] 12.7 Support KEYVAULT_TOKEN and KEYVAULT_API_URL environment variable overrides

### 13.0 CLI Auth Commands (login, logout, unlock, lock) ✅
- [x] 13.1 Create `src/commands/login.ts` - Prompt for API token, validate via GET /api/cli/user
- [x] 13.2 Save token to `~/.keyvault/config.json` on successful login
- [x] 13.3 Display "Logged in as {email}" confirmation
- [x] 13.4 Create `src/commands/logout.ts` - Clear config and vault session
- [x] 13.5 Create `src/commands/unlock.ts` - Prompt for master password
- [x] 13.6 Implement PBKDF2 key derivation (600k iterations, SHA-256)
- [x] 13.7 Unwrap personal vault key using derived KEK
- [x] 13.8 Cache vault key in `~/.keyvault/vault-session` (encrypted with machine key)
- [x] 13.9 Set 24-hour session expiration
- [x] 13.10 Create `src/commands/lock.ts` - Clear vault session
- [x] 13.11 Add rate limiting for failed unlock attempts (local)

### 14.0 CLI Crypto Module ✅
- [x] 14.1 Create `src/lib/crypto.ts` with Node.js crypto module
- [x] 14.2 Implement `deriveKEK(password, salt)` - PBKDF2 matching web implementation
- [x] 14.3 Implement `unwrapVaultKey(wrappedKey, iv, kek, userId)` - AES-256-GCM with AAD
- [x] 14.4 Implement `unwrapProjectKey(wrappedKey, iv, vaultKey, userId, projectId)` - AES-256-GCM
- [x] 14.5 Implement `decryptSecret(encrypted, iv, projectKey, metadata)` - AES-256-GCM with AAD
- [x] 14.6 Implement `encryptSecret(value, projectKey, metadata)` - For push operations
- [x] 14.7 Implement `getMachineKey()` - Machine-specific key for session encryption
- [x] 14.8 Ensure all AAD formats match web exactly (critical for decryption)

### 15.0 CLI Vault Session Management ✅
- [x] 15.1 Create `src/lib/vault-session.ts` for session file management
- [x] 15.2 Implement `getVaultKey()` - Check session validity, decrypt cached key
- [x] 15.3 Implement `saveVaultKey(key, expiration)` - Encrypt and save to file
- [x] 15.4 Implement `clearVaultSession()` - Delete session file
- [x] 15.5 Implement `isVaultUnlocked()` - Check if valid session exists
- [x] 15.6 Implement `ensureVaultUnlocked()` - Auto-prompt if locked
- [x] 15.7 Add session file permissions (0600)

### 16.0 CLI Project Commands (init, list) ✅
- [x] 16.1 Create `src/commands/init.ts` - Interactive project setup
- [x] 16.2 Prompt for organization selection from GET /api/cli/projects
- [x] 16.3 Prompt for project selection
- [x] 16.4 Prompt for default environment
- [x] 16.5 Generate `.keyvault.json` in project directory
- [x] 16.6 Create `src/commands/list.ts` - Display projects/environments tree
- [x] 16.7 Add `.keyvault.json` to `.gitignore` automatically

### 17.0 CLI Secret Commands (pull, push, run) ✅
- [x] 17.1 Create `src/commands/pull.ts` with environment option
- [x] 17.2 Fetch encrypted secrets from GET /api/cli/secrets
- [x] 17.3 Decrypt secrets locally using project vault key
- [x] 17.4 Implement conflict detection (compare with local .env)
- [x] 17.5 Add --force flag to skip conflict prompts
- [x] 17.6 Write decrypted secrets to .env file
- [x] 17.7 Create `src/commands/push.ts` with validation
- [x] 17.8 Parse local .env file
- [x] 17.9 Encrypt secrets locally before sending
- [x] 17.10 Send to POST /api/cli/secrets/push with conflict detection
- [x] 17.11 Handle conflict response with user prompts
- [x] 17.12 Add --dry-run flag to preview changes
- [x] 17.13 Create `src/commands/run.ts` - Execute command with secrets injected
- [x] 17.14 Implement `run` with child_process.spawn, stdio: "inherit"
- [x] 17.15 Forward signals (SIGINT, SIGTERM) to child process
- [x] 17.16 Exit with child's exit code

### 18.0 CLI .env Parser ✅
- [x] 18.1 Create `src/lib/env-parser.ts`
- [x] 18.2 Implement `parseEnvFile(content)` - Handle quotes, multiline, comments
- [x] 18.3 Implement `serializeEnvFile(secrets)` - Generate .env content
- [x] 18.4 Handle edge cases: empty values, special characters, UTF-8
- [x] 18.5 Preserve comments and order when possible

### 19.0 CLI Output & UX ✅
- [x] 19.1 Create `src/lib/output.ts` with chalk-based helpers
- [x] 19.2 Implement success/error/warning/info message functions
- [x] 19.3 Add spinners using ora for long operations
- [x] 19.4 Create tree formatting for list commands
- [x] 19.5 Format environment names with colors

### 20.0 CLI Testing & Documentation (PARTIAL)
- [x] 20.1 Write README.md with installation and usage instructions
- [x] 20.2 Add examples for common workflows
- [x] 20.3 Document environment variables and config options
- [x] 20.4 Add --help text for all commands
- [ ] 20.5 Create unit tests for crypto module (verify decryption matches web)
- [ ] 20.6 Create integration tests for API client
- [ ] 20.7 Add test fixtures with sample encrypted data
- [ ] 20.8 Publish to npm as `@keyvault/cli`

---

## Implementation Order (CLI Package)

```
11.0 Package Setup
    ↓
12.0 Config & API Client
    ↓
13.0 Auth Commands (login/logout)
    ↓
14.0 Crypto Module
    ↓
15.0 Vault Session (unlock/lock)
    ↓
16.0 Project Commands (init/list)
    ↓
17.0 Secret Commands (pull/push/diff/run)
    ↓
18.0 .env Parser
    ↓
19.0 Output & UX
    ↓
20.0 Testing & Docs
```

---

## Security Checklist (CLI)

Before marking any CLI task complete, verify:

- [ ] Master password never sent over network (only derived KEK used locally)
- [ ] Vault key cached with machine-specific encryption
- [ ] Config file permissions are 0600
- [ ] No secrets logged to console or files
- [ ] API token stored securely in config
- [ ] Rate limiting for failed unlock attempts
- [ ] Proper cleanup on logout/lock
- [ ] AAD format matches web implementation exactly

---

## Definition of Done

Each sub-task is complete when:
1. Code compiles with TypeScript strict mode
2. Manual testing confirms functionality works
3. Security checklist items verified
4. CLI --help shows correct documentation
5. Works on macOS, Linux, and Windows

---

## API Endpoints Reference (for CLI)

| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `/api/cli/user` | GET | Token/Session | Get user + vault unlock data |
| `/api/cli/projects` | GET | Token/Session | List accessible projects |
| `/api/cli/secrets` | GET | Token (READ) | Fetch encrypted secrets |
| `/api/cli/secrets/push` | POST | Token (WRITE) | Push with conflict detection |

---

## Rate Limits Reference

| Operation | FREE | PRO | TEAM | TEAM_PLUS | ENTERPRISE |
|-----------|------|-----|------|-----------|------------|
| Token Auth | 100/min | 500/min | 1000/min | 2000/min | 5000/min |
| Secret Pull | 60/min | 300/min | 600/min | 1200/min | 3000/min |
| Secret Push | 30/min | 150/min | 300/min | 600/min | 1500/min |

---

## Token Limits Reference

| Plan | Max Tokens | Scopes | Non-Expiring | Max Exp | Admin |
|------|-----------|--------|--------------|---------|-------|
| FREE | 2 | PROJECT, ENV | No | 90 days | No |
| PRO | 10 | ALL | Yes | - | Yes |
| TEAM | 50 | ALL | Yes | - | Yes |
| TEAM_PLUS | 100 | ALL | Yes | - | Yes |
| ENTERPRISE | Unlimited | ALL | Yes | - | Yes |
