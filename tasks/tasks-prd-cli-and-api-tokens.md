# Tasks: CLI Tool & API Token System

> **PRD Reference:** `/tasks/prd-cli-and-api-tokens.md`
> **Status:** In Progress
> **Scope:** Web Application (CLI will be a separate repository)

---

## Relevant Files

*(Updated as implementation progresses)*

### Database & Schema
- `prisma/schema.prisma` - Add ApiToken model, TokenPermission, TokenScopeType, TokenSource enums
- `lib/generated/prisma/` - Prisma client (auto-generated)

### Token Utilities
- `lib/crypto/tokens.ts` - Token generation, hashing, and verification functions (NEW)
- `lib/auth/token-auth.ts` - Token authentication middleware for API routes (NEW)
- `lib/auth/token-permissions.ts` - Permission and scope checking utilities (NEW)

### API Routes
- `app/api/tokens/route.ts` - POST (create), GET (list) tokens (NEW)
- `app/api/tokens/[tokenId]/route.ts` - DELETE (revoke) token (NEW)
- `app/api/tokens/[tokenId]/rotate/route.ts` - POST (rotate) token (NEW)
- `app/api/cli/user/route.ts` - GET user info for CLI (NEW)
- `app/api/cli/projects/route.ts` - GET projects accessible via token (NEW)
- `app/api/cli/secrets/route.ts` - GET encrypted secrets for CLI (NEW)
- `app/api/cli/secrets/push/route.ts` - POST push secrets with conflict detection (NEW)

### Frontend Components
- `app/(dashboard)/dashboard/settings/tokens/page.tsx` - Token management page (NEW)
- `components/tokens/create-token-dialog.tsx` - Token creation dialog (NEW)
- `components/tokens/token-list.tsx` - Token list with filters (NEW)
- `components/tokens/token-row.tsx` - Individual token display (NEW)
- `components/tokens/scope-selector.tsx` - Cascading scope selector (NEW)
- `components/tokens/new-token-modal.tsx` - Copy-once token display modal (NEW)

### Billing & Limits
- `lib/billing/token-limits.ts` - Token limits by plan (NEW)
- `lib/billing/limits.ts` - Add canCreateToken function (MODIFY)
- `lib/billing/plans.ts` - Add token-related plan limits (MODIFY)

### Rate Limiting
- `lib/rate-limit.ts` - Rate limiting utilities using Upstash Redis (NEW)

### Audit Logging
- `lib/audit.ts` - Add TOKEN_* and CLI_* audit actions (MODIFY)

### Cron Jobs
- `app/api/cron/expire-tokens/route.ts` - Hourly token expiration job (NEW)
- `app/api/cron/warn-inactive-tokens/route.ts` - Weekly inactive token warning (NEW)

### Notes

- This task list covers the **web application** portion only. The CLI package (`@keyvault/cli`) will be implemented in a separate repository.
- All API routes must support both session auth (web) and token auth (CLI/API).
- Token values are shown only once at creation/rotation - never stored in plaintext.
- Zero-knowledge architecture must be preserved - tokens authenticate but don't decrypt secrets.
- Database is in production - all migrations must be non-destructive.
- Use `bun run build` and `bun lint` to verify no build/lint errors after each task.

---

## Tasks

- [x] 1.0 Database Schema & Migration for API Tokens
  - [x] 1.1 Add `TokenPermission` enum to schema with values: `READ`, `WRITE`, `ADMIN`
  - [x] 1.2 Add `TokenScopeType` enum to schema with values: `ALL`, `ORGANIZATION`, `PROJECT`, `ENVIRONMENT`
  - [x] 1.3 Add `TokenSource` enum to schema with values: `CLI`, `API`, `INTEGRATION`
  - [x] 1.4 Add `ApiToken` model with all fields: id, userId, name, tokenPrefix, tokenHash (unique), permissions (array), scopeType, scopeId, expiresAt, lastUsedAt, lastUsedIp, lastUsedUserAgent, lastUsedSource, usageCount, revokedAt, createdAt, updatedAt
  - [x] 1.5 Add `apiTokens` relation to User model: `apiTokens ApiToken[]`
  - [x] 1.6 Add database indexes for ApiToken: userId, tokenHash (covered by unique), expiresAt+revokedAt, scopeType+scopeId, lastUsedAt
  - [x] 1.7 Run `npx prisma migrate dev --name add_api_tokens` to create migration
  - [x] 1.8 Run `npx prisma generate` to regenerate Prisma client
  - [x] 1.9 Verify migration is safe for production (no data loss, all columns have defaults or are nullable)

- [x] 2.0 Token Utilities & Cryptographic Functions
  - [x] 2.1 Create `lib/crypto/tokens.ts` file with proper TypeScript types
  - [x] 2.2 Implement `generateSecureToken(length: number): string` using `crypto.randomBytes` with base64url encoding
  - [x] 2.3 Implement `generateApiToken(): { token: string; prefix: string; hash: string }` that creates `kv_` prefixed token, extracts 8-char prefix, and returns SHA-256 hash
  - [x] 2.4 Implement `hashToken(token: string): string` using SHA-256 from Node.js crypto module
  - [x] 2.5 Implement `verifyTokenHash(token: string, storedHash: string): boolean` using `crypto.timingSafeEqual` for constant-time comparison
  - [x] 2.6 Add JSDoc comments and export all functions
  - [x] 2.7 Verify build passes with `bun run build`

- [x] 3.0 Token Authentication Middleware
  - [x] 3.1 Create `lib/auth/token-auth.ts` file with TypeScript interfaces for `TokenAuthResult` and `TokenAuthError`
  - [x] 3.2 Implement `getClientIp(request: NextRequest): string | undefined` to extract IP from x-forwarded-for, x-real-ip, cf-connecting-ip headers
  - [x] 3.3 Implement `detectSource(userAgent: string | null): TokenSource` to detect CLI, INTEGRATION, or API from User-Agent
  - [x] 3.4 Implement `authenticateToken(request: NextRequest): Promise<TokenAuthResult | TokenAuthError | null>` with full validation logic (format check, hash lookup, expiration, revocation)
  - [x] 3.5 Add non-blocking usage stats update (lastUsedAt, lastUsedIp, lastUsedUserAgent, lastUsedSource, usageCount increment)
  - [x] 3.6 Create `lib/auth/token-permissions.ts` with `checkTokenPermission()` function
  - [x] 3.7 Implement `assertTokenScope(token: ApiToken, resourceType, resourceId): Promise<void>` for scope enforcement with proper error throwing
  - [x] 3.8 Implement `getResourceHierarchy(resourceType, resourceId)` helper to get org/project/env hierarchy for scope checking
  - [x] 3.9 Add comprehensive JSDoc comments explaining security considerations
  - [x] 3.10 Verify build passes and no TypeScript errors

- [x] 4.0 Token Management API Routes
  - [x] 4.1 Create `app/api/tokens/route.ts` with GET handler to list user's tokens (session auth only)
  - [x] 4.2 Add Zod schema for token list response with computed fields (isExpired, isRevoked, scopeName)
  - [x] 4.3 Implement POST handler in `app/api/tokens/route.ts` to create new token with Zod validation
  - [x] 4.4 Add token creation validation: check plan limits, scope restrictions, permission restrictions
  - [x] 4.5 Return full token in POST response (only time it's ever returned)
  - [x] 4.6 Create `app/api/tokens/[tokenId]/route.ts` with DELETE handler to revoke token (soft-delete with revokedAt)
  - [x] 4.7 Create `app/api/tokens/[tokenId]/rotate/route.ts` with POST handler to rotate token
  - [x] 4.8 Implement rotate as transaction: revoke old token, create new with same permissions/scope
  - [x] 4.9 Add audit logging for all token operations (created, revoked, rotated)
  - [x] 4.10 Verify all routes return proper error responses with standardized format

- [x] 5.0 CLI API Endpoints
  - [x] 5.1 Create `app/api/cli/user/route.ts` with GET handler supporting both session and token auth
  - [x] 5.2 Return user info including wrappedVaultKey, wrappedKeyIV, kdfSalt, kdfIterations for vault unlock
  - [x] 5.3 Create `app/api/cli/projects/route.ts` with GET handler to list accessible projects
  - [x] 5.4 Filter projects by token scope (return only projects within token's scope)
  - [x] 5.5 Include environments for each project with id, name, color
  - [x] 5.6 Create `app/api/cli/secrets/route.ts` with GET handler to fetch encrypted secrets
  - [x] 5.7 Return secrets with encryptedValue, encryptedValueIV, updatedAt plus userProjectKey data for decryption
  - [x] 5.8 Check token has READ permission and scope includes requested project/environment
  - [x] 5.9 Create `app/api/cli/secrets/push/route.ts` with POST handler for pushing secrets
  - [x] 5.10 Implement conflict detection using expectedUpdatedAt timestamp comparison
  - [x] 5.11 Check token has WRITE permission for push operations
  - [x] 5.12 Return detailed response with created, updated, conflicts counts
  - [x] 5.13 Add audit logging for CLI operations (cli.pull, cli.push)

- [x] 6.0 Frontend Token Management UI
  - [x] 6.1 Create `app/(dashboard)/dashboard/settings/tokens/page.tsx` with basic layout matching existing settings pages
  - [x] 6.2 Add "API Tokens" link to settings sidebar navigation (update layout or navigation component)
  - [x] 6.3 Create `components/tokens/token-list.tsx` with React Query to fetch tokens from GET /api/tokens
  - [x] 6.4 Add search filter for token name and status filter (all, active, expired, revoked)
  - [x] 6.5 Add permission filter (all, READ, WRITE, ADMIN)
  - [x] 6.6 Create `components/tokens/token-row.tsx` to display individual token with badges for permissions, scope, status
  - [x] 6.7 Show token prefix as `kv_xxxxx***`, last used time, usage count, expiration
  - [x] 6.8 Add dropdown menu with Rotate and Revoke actions
  - [x] 6.9 Create `components/tokens/create-token-dialog.tsx` with form for name, permissions, scope, expiration
  - [x] 6.10 Create `components/tokens/scope-selector.tsx` with cascading dropdowns (Org → Project → Environment)
  - [x] 6.11 Show "Recommended" badge on PROJECT scope, "Broad access" warning on ALL scope
  - [x] 6.12 Create `components/tokens/new-token-modal.tsx` with copy-once UX (blocks close until copied)
  - [x] 6.13 Add useMutation hooks for create, revoke, rotate operations with proper cache invalidation
  - [x] 6.14 Add toast notifications for success/error states
  - [x] 6.15 Add empty state with helpful message and Create Token button
  - [x] 6.16 Add loading skeleton for token list
  - [x] 6.17 Verify responsive design works on mobile

- [x] 7.0 Plan-Based Token Limits & Billing Integration
  - [x] 7.1 Create `lib/billing/token-limits.ts` with TOKEN_LIMITS constant defining limits per plan
  - [x] 7.2 Define FREE plan: maxTokens=2, maxScope=[PROJECT, ENVIRONMENT], allowNonExpiring=false, maxExpirationDays=90, allowAdminPermission=false
  - [x] 7.3 Define PRO plan: maxTokens=10, all scopes allowed, allowNonExpiring=true, allowAdminPermission=true
  - [x] 7.4 Define TEAM/TEAM_PLUS/ENTERPRISE plans with appropriate limits
  - [x] 7.5 Implement `validateTokenCreation(userId, params): Promise<{ valid: boolean; error?: string }>` function
  - [x] 7.6 Add token count check against plan limit
  - [x] 7.7 Add scope restriction check based on plan
  - [x] 7.8 Add non-expiring token check for FREE plan (enforce max 90 days)
  - [x] 7.9 Add ADMIN permission check for FREE plan
  - [x] 7.10 Update `lib/billing/plans.ts` to include token-related fields in PlanLimits type
  - [x] 7.11 Add `canCreateToken(userId): Promise<LimitCheckResult>` to `lib/billing/limits.ts`
  - [ ] 7.12 Display plan limits in Create Token dialog UI (show current count / max)
  - [ ] 7.13 Show upgrade prompt when limits reached

- [x] 8.0 Rate Limiting Infrastructure
  - [x] 8.1 Add `@upstash/ratelimit` and `@upstash/redis` packages to dependencies
  - [x] 8.2 Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to environment variables
  - [x] 8.3 Create `lib/rate-limit.ts` with Redis client initialization
  - [x] 8.4 Create `tokenAuthLimiter` with sliding window (100/min default for FREE)
  - [x] 8.5 Create `secretPullLimiter` with sliding window (60/min for FREE)
  - [x] 8.6 Create `secretPushLimiter` with sliding window (30/min for FREE)
  - [x] 8.7 Create `tokenCreationLimiter` with sliding window (5/hour for FREE)
  - [x] 8.8 Implement `getRateLimitForUser(userId, operation)` to return plan-appropriate limiter
  - [x] 8.9 Create `applyRateLimit(request, limiter, identifier): Promise<RateLimitResult>` helper
  - [x] 8.10 Add rate limit headers to all API responses: X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset
  - [x] 8.11 Return standardized 429 response with retryAfter, limit, remaining, resetAt
  - [x] 8.12 Apply rate limiting to token auth middleware
  - [x] 8.13 Apply rate limiting to CLI API endpoints
  - [x] 8.14 Apply rate limiting to token creation endpoint

- [ ] 9.0 Audit Logging Enhancements
  - [x] 9.1 Add token-related actions to AUDIT_ACTIONS in `lib/audit.ts`: TOKEN_CREATED, TOKEN_REVOKED, TOKEN_ROTATED, TOKEN_USED, TOKEN_EXPIRED, TOKEN_FAILED_AUTH
  - [x] 9.2 Add CLI-related actions to AUDIT_ACTIONS: CLI_PULL, CLI_PUSH, CLI_LOGIN, CLI_VAULT_UNLOCK
  - [ ] 9.3 Update AuditLog model if needed to support source field (CLI, API, WEB)
  - [ ] 9.4 Create helper `createTokenAuditLog(params)` with token-specific metadata
  - [ ] 9.5 Log TOKEN_FAILED_AUTH for invalid token attempts (rate limit these logs)
  - [ ] 9.6 Log TOKEN_USED on successful token authentication (consider sampling for high-volume)
  - [ ] 9.7 Include tokenPrefix, permissions, scope in token audit logs (never log full token)
  - [ ] 9.8 Add source field (cli/api/web) to CLI operation audit logs
  - [ ] 9.9 Update audit log retention based on plan (already exists, verify token logs are included)

- [x] 10.0 Housekeeping Cron Jobs
  - [x] 10.1 Create `app/api/cron/expire-tokens/route.ts` with POST handler
  - [x] 10.2 Add cron authentication (verify request comes from Vercel cron or has secret)
  - [x] 10.3 Query tokens where expiresAt <= now AND revokedAt is null
  - [x] 10.4 Soft-delete expired tokens by setting revokedAt = now
  - [x] 10.5 Create audit log entry for each expired token (TOKEN_EXPIRED action)
  - [x] 10.6 Return count of expired tokens in response
  - [x] 10.7 Create `app/api/cron/warn-inactive-tokens/route.ts` with POST handler
  - [x] 10.8 Query non-expiring tokens (expiresAt is null) unused for 30+ days
  - [x] 10.9 Group inactive tokens by user for batch notification
  - [x] 10.10 Log warning (email sending is out of scope for now, just log)
  - [x] 10.11 Add cron configuration to vercel.json: expire-tokens hourly, warn-inactive weekly
  - [x] 10.12 Add health check endpoint or logging to verify cron jobs are running

---

## Implementation Order & Dependencies

```
1.0 Database Schema (no dependencies)
    ↓
2.0 Token Utilities (depends on 1.0 for types)
    ↓
3.0 Token Auth Middleware (depends on 2.0)
    ↓
4.0 Token Management APIs (depends on 2.0, 3.0)
    ↓
5.0 CLI API Endpoints (depends on 3.0, 4.0)
    ↓
6.0 Frontend Token UI (depends on 4.0)
    ↓
7.0 Plan-Based Limits (can start after 4.0, integrates with 6.0)
    ↓
8.0 Rate Limiting (can start after 3.0, applies to 4.0, 5.0)
    ↓
9.0 Audit Logging (can start after 4.0, integrates throughout)
    ↓
10.0 Cron Jobs (depends on 1.0, 9.0)
```

---

## Security Checklist

Before marking any task complete, verify:

- [ ] No `any` types used - all TypeScript is strictly typed
- [ ] Zod validation on all API inputs
- [ ] Proper error handling (no raw errors exposed to client)
- [ ] Token hash stored, never plaintext
- [ ] Constant-time comparison for token verification
- [ ] Audit logs created for security-relevant operations
- [ ] Rate limiting applied to prevent abuse
- [ ] RBAC checks before any data access
- [ ] No secrets logged (use tokenPrefix, never full token)

---

## Definition of Done

Each sub-task is complete when:
1. Code is implemented following existing patterns
2. TypeScript compiles with no errors (`bun run build`)
3. Linting passes (`bun lint`)
4. Manual testing confirms functionality works
5. Security checklist items verified
6. Relevant Files section updated if new files created
