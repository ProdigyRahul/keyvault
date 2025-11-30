# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

KeyVault is a zero-knowledge secrets management application built with Next.js 16. Secrets are encrypted client-side before reaching the server - the server never sees plaintext keys or secrets.

## Commands

```bash
bun dev          # Start development server
bun build        # Build for production
bun lint         # Run ESLint
bun start        # Start production server

# Database
npx prisma migrate dev    # Run migrations in development
npx prisma generate       # Generate Prisma client (also runs via postinstall)
npx prisma db pull        # Pull schema from database
```

## Architecture

### Zero-Knowledge Encryption Hierarchy

The encryption model uses a 3-layer key hierarchy:
1. **Master Password** → derives KEK (Key Encryption Key) via PBKDF2
2. **Personal Vault Key** → user's root encryption key, wrapped with KEK
3. **Project Vault Key** → per-project key wrapped with personal vault key

Secrets are encrypted with AES-256-GCM using the project vault key. AAD (Additional Authenticated Data) binds secrets to their org/project/env/secret IDs to prevent tampering.

### Multi-User Key Sharing

Team collaboration uses RSA-3072 key pairs:
- Each user generates an RSA keypair on first vault unlock
- Project keys are shared by encrypting with recipient's public key
- `ProjectKeyShare` stores pending RSA-wrapped keys for new members
- `UserProjectKey` stores the member's copy wrapped with their personal vault key

### Session Management

Two separate session types:
- **Auth Session**: Better Auth handles authentication (7-day expiry)
- **Vault Session**: Client-side vault unlock state stored in SessionStorage + cookie (24-hour browser-enforced expiry)

The vault must be unlocked to decrypt secrets. See `lib/vault/session.ts`.

### Key Directories

- `app/` - Next.js App Router pages and API routes
- `lib/` - Core utilities and business logic
  - `lib/crypto/` - Encryption utilities (RSA, AES, token generation)
  - `lib/secrets/` - Secret encryption/decryption with AAD
  - `lib/projects/` - Project key generation and sharing
  - `lib/billing/` - DodoPayments integration and plan limits
  - `lib/rbac.ts` - Role-based access control (org/project/env levels)
  - `lib/auth.ts` - Better Auth configuration
  - `lib/vault/session.ts` - Vault unlock session management
- `hooks/` - React hooks for vault key management and team features
- `components/` - React components (ui/ contains shadcn/ui components)
- `contexts/` - React context providers (organization, breadcrumb)
- `prisma/` - Database schema and migrations

### RBAC Hierarchy

Access control cascades through three levels:
1. **Organization**: OWNER > ADMIN > MEMBER > VIEWER
2. **Project**: ADMIN > MEMBER > VIEWER (org OWNER/ADMIN bypass restrictions)
3. **Environment**: MEMBER > VIEWER (explicit grants required, secure by default)

Use functions from `lib/rbac.ts` for permission checks.

### Database

PostgreSQL with Prisma ORM. Prisma client is generated to `lib/generated/prisma/`.

Key models: `User`, `Organization`, `Project`, `Environment`, `Secret`, `UserProjectKey`, `ProjectKeyShare`, `UserKeyPair`

### Billing

DodoPayments integration with plan tiers: FREE, PRO, TEAM, TEAM_PLUS, ENTERPRISE. Plans defined in `lib/billing/plans.ts` with limits in `lib/billing/limits.ts`.

**Trials**: DodoPayments native trials (14 days, card required upfront). Trial users are PRO with `trialEndsAt` set. The `hasHadTrial` field prevents abuse.

### Tech Stack

- Next.js 16 with App Router
- React 19 with React Compiler
- TypeScript (strict mode)
- Prisma with PostgreSQL
- Better Auth for authentication
- TanStack Query for data fetching
- Tailwind CSS v4 with shadcn/ui
- Web Crypto API for client-side encryption

### Path Aliases

`@/*` maps to the project root (e.g., `@/lib/auth`, `@/components/ui/button`)
