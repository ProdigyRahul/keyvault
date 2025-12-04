KeyVault.sh

## 📋 Executive Summary

### The Problem (Jobs-to-be-Done)

**When developers are building applications,**
**They want to securely manage API keys without exposing them in code,**
**So they can ship faster, sleep better, and never leak credentials.**

**Current pain points:**

- API keys scattered across `.env` files, Slack messages, and sticky notes
- No visibility into who has access to what
- Keys hardcoded in repos (GitHub has 200M+ leaked secrets)
- Onboarding nightmares: "Where's the Stripe key?"
- No audit trail when keys are accessed or rotated
- Fear of production outages from lost/rotated keys
- Compliance issues (SOC 2, GDPR require audit logs)

### The Solution

**KeyVault.sh** - A zero-knowledge web application that stores API keys in an encrypted vault with:

- **Client-side encryption**: We literally cannot see your keys (even if we wanted to)
- **Team collaboration**: Built for teams from day one, not bolted on
- **Beautiful UX**: 10x better than HashiCorp Vault or AWS Secrets Manager
- **5-minute setup**: From signup to first key stored in under 5 minutes
- **Transparent pricing**: $20/user/month for teams, no hidden fees

### Target Market

**Primary (80% of revenue):**

- Small to mid-size dev teams (3-20 developers)
- Startups with security concerns
- Agencies managing multiple clients

**Secondary (15% of revenue):**

- Solo developers with multiple projects
- Freelance developers

**Tertiary (5% of revenue, future):**

- Engineering teams at scale-ups (20-100 devs)
- Enterprises with compliance requirements

### Business Model

**Freemium SaaS** with viral growth mechanics:

- Free tier: 1 user, 10 keys (trust builder + advocacy)
- Developer: $5/mo (solo developers)
- Team: $5/user/mo (primary revenue driver)
- Enterprise: (future, compliance-driven)

**Revenue projections (first 90 days):**

- Month 1: $200 MRR (10 teams × $10/user × 1 user)
- Month 2: $800 MRR (20 teams × $10/user × 2 users avg)
- Month 3: $2,000 MRR (50 teams × $10/user × 2 users avg)

### Competitive Advantages

1. **Zero-knowledge architecture** (we can't see keys even with DB access)
2. **Built for teams first** (not single-user tool with team features bolted on)
3. **Beautiful, fast UI** (designed by developers, for developers)
4. **Transparent pricing** ($10/user vs. enterprise-only competitors)
5. **No vendor lock-in** (export anytime, self-host option later)

## 🎯 Product Vision & Strategy

### Vision Statement

"Make API key management so secure and delightful that every development team chooses KeyVault over insecure `.env` files."

### Mission

Eliminate API key leaks and security breaches caused by poor secret management practices.

### Core Principles

1. **Security by Default** - Zero-knowledge is non-negotiable
2. **Developer Experience** - Must feel faster than using `.env` files
3. **Team-First Design** - Collaboration is core, not an add-on
4. **Radical Transparency** - Open about security, pricing, and roadmap
5. **Ship Fast, Iterate** - MVP in 21 days, improve based on feedback

### Why We Will Win

#### 1. Zero-Knowledge = Trust

**Competitors (Doppler, Vault, AWS) can see your keys.**
We literally cannot. Even with database access, your keys are encrypted client-side with your master password that we never see.

This is the **trust differentiator** in a crowded market.

#### 2. Better Developer Experience

**Competitors are complex, slow, enterprise-focused.**
We're fast, beautiful, and built by developers who feel the pain daily.

Time to value comparison:

- HashiCorp Vault: 2-4 hours to set up
- AWS Secrets Manager: 1-2 hours (AWS account, IAM, SDK)
- KeyVault.sh: **5 minutes**

#### 3. Team Collaboration Built-In

**Competitors treat teams as an afterthought.**
We designed for teams from day one:

- Invite teammates (viral growth)
- Role-based access (OWNER/ADMIN/MEMBER)
- Project-level permissions
- Audit logs (who accessed what, when)

#### 4. Transparent Pricing

**Competitors hide pricing behind "Contact Sales".**
Our pricing is on the homepage:

- Free: 1 user, 20 keys
- Team: $5/user/month (simple, predictable)

No surprise bills. No "contact sales" friction.

### Product Strategy

#### Phase 1 (Days 1-21): MVP Web App

- Secure storage (client-side encryption)
- Team collaboration (invite, roles, permissions)
- Basic audit logs
- Copy-paste workflow
- **Goal**: Prove product-market fit

#### Phase 2 (Months 2-3): Developer Tools

- CLI tool (Rust/Go)
- SDK libraries (Node.js, Python)
- .env file sync
- **Goal**: Increase stickiness

#### Phase 3 (Months 4-6): Enterprise Features

- SSO/SAML
- Auto-rotation
- Secret scanning
- Compliance (SOC 2)
- **Goal**: Upsell to Enterprise tier

#### Phase 4 (Months 7-12): Platform

- Marketplace for integrations
- Terraform provider
- Kubernetes operator
- **Goal**: Become the de facto secrets platform

## 🔐 Security Architecture (Deep Dive)

### Threat Model

**Assumptions:**

1. **Attacker controls the network** (man-in-the-middle attacks possible)
2. **Attacker may compromise the server** (DB breach, server takeover)
3. **Attacker may attempt XSS/CSRF** (inject malicious code)
4. **Attacker may brute-force passwords** (credential stuffing)
5. **Insider threats exist** (malicious employee, compromised admin)

**Goals:**

1. **Confidentiality**: Secrets remain encrypted even if DB/server is compromised
2. **Integrity**: Secrets cannot be tampered with undetected
3. **Availability**: System remains available during attacks (DDoS mitigation)
4. **Auditability**: All access is logged and traceable
5. **Non-repudiation**: Actions cannot be denied by users

### Zero-Knowledge Cryptography Model

#### Overview: Three-Layer Security

```
┌─────────────────────────────────────────────────────────────┐
│ Layer 1: User Authentication (Account Access)              │
│ - Email + Password (hashed with Argon2id)                  │
│ - 2FA (TOTP, mandatory for teams)                          │
│ - Session tokens (short-lived JWT)                         │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ Layer 2: Vault Access (Master Password)                    │
│ - Master password (separate from account password)         │
│ - NEVER sent to server, NEVER stored                       │
│ - Derives vault encryption key client-side                 │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ Layer 3: Secret Encryption (Per-Secret Keys)               │
│ - Each secret encrypted with unique IV                     │
│ - AAD binding (orgId, projectId, secretId)                │
│ - Prevents ciphertext swapping attacks                     │
└─────────────────────────────────────────────────────────────┘
```

PBKDF2 mainly

## 🏗️ Technical Architecture

### Tech Stack (Rationale)

#### Frontend

**Framework: Next.js 16+ (App Router)**

- **Why**: React Server Components reduce JS bundle size
- **Why**: Built-in API routes (no separate backend)
- **Why**: Edge runtime support (future optimization)
- **Why**: Excellent TypeScript support

**UI Library: React 19+**

- **Why**: Component reusability
- **Why**: Large ecosystem
- **Why**: Concurrent rendering (better UX)

**Styling: Tailwind CSS + shadcn/ui**

- **Why**: Utility-first (fast development)
- **Why**: shadcn/ui provides accessible components
- **Why**: Easy to customize (not a design system straightjacket)

**State Management: Zustand**

- **Why**: Simpler than Redux
- **Why**: Better TypeScript support than Context API
- **Why**: Smaller bundle size (1KB)

**Forms: React Hook Form + Zod**

- **Why**: Best TypeScript integration
- **Why**: Zod schemas are reusable on backend
- **Why**: Excellent performance (fewer re-renders)

**Package Manager**

- bun always
- bun add
- bun run build
- bun dev/start

**ORM: Prisma**

- **Why**: Type-safe (generated types from schema)
- **Why**: Great migrations
- **Why**: Prevents SQL injection by default
- **Why**: Excellent tooling (Prisma Studio for debugging)

#### Database

**Primary: PostgreSQL (Neon)**

**Why Postgres over MySQL/Mongo:**

- JSONB support (flexible metadata)
- Better complex queries (joins, CTEs)
- Row-level security (future multi-tenancy)
- Excellent indexing performance

**Why Neon:**

- Serverless (auto-scales)
- Generous free tier (500MB, 10GB transfer)
- Excellent DX (instant branch databases)
- No cold starts

#### Caching & Rate Limiting

**Redis: Upstash**

**Why Upstash over self-hosted Redis:**

- Serverless (pay per request)
- No cold starts
- Built-in rate limiting library
- REST API (works on Edge runtime)

#### Hosting & Deployment

**Vercel (recommended)**

**Why Vercel:**

- Made by Next.js creators (best integration)
- Zero config deployment (git push = deploy)
- Edge network (global low latency)
- Preview deployments (every PR gets a URL)
- Free SSL/HTTPS
- Excellent DX

## 🚀 MVP Feature Breakdown (21-Day Sprint)

### Overview: Three Weeks to Launch

**Week 1 (Days 1-7): Foundation**

- Auth + Org model
- Client-side encryption
- First secret storage

**Week 2 (Days 8-14): Team Collaboration**

- RBAC + invites
- Projects + environments
- Audit logs

**Week 3 (Days 15-21): Polish + Launch**

- .env import/export
- Settings + billing
- Landing page + docs

### 📅 Day 1-2: Project Setup & Auth Foundation

#### Goals:

- [x] Project scaffolding and folder strucutre and shadcn setup and color theme (Next.js + Prisma)
- [x] Basic auth (signup/login) with better auth and google and github
- [x] Database schema
- [x] Development environment

**Success Criteria:**

- [x] User can sign up with email + password
- [x] User can log in
- [x] Session persists across page refreshes
- [x] Protected routes redirect to login

---

### 📅 Day 3-4: Master Password & Encryption Setup

#### Goals:

- [x] Master password flow
- [x] Client-side key derivation
- [x] Web Worker for KDF
- [x] Vault key wrapping

**Success Criteria:**

- [x] User can set master password after signup
- [x] KDF runs in Web Worker (UI doesn't freeze)
- [x] Wrapped vault key stored in database
- [x] Master password never sent to server (check network tab)

### 📅 Day 5-7: Organization & First Secret

#### Goals:

- [x] Create organization flow
- [x] Create project + environment
- [x] Store first encrypted secret
- [x] View secret list

**Success Criteria:**

- [x] User can create organization
- [x] User can add first encrypted secret
- [x] Secret is encrypted client-side before sending
- [x] Server never sees plaintext (verify in network tab)
- [x] User can view list of secrets (values masked)
- [x] User can reveal secret value (decrypts locally)
- [x] User can copy secret to clipboard

---

### 📅 Day 8-10: Team Collaboration & Invites

#### Goals:

- [x] Invite team members via email
- [x] Accept invitation flow
- [x] Team zero-knowledge sharing (wrapped keys)
- [x] Role-based access control

**Success Criteria:**

- [x] Owner/admin can invite members via email
- [x] Invite email sent with secure token
- [x] Invited user can accept and join org
- [x] Org vault key wrapped for new member
- [x] New member can decrypt org secrets

---

### 📅 Day 11-14: Audit Logs & RBAC

#### Goals:

- [x] Log all secret access events
- [x] Audit log viewer UI
- [ ] CSV export
- [x] Role-based permission checks
- [x] Project-level access control

**Success Criteria:**

- [x] All secret operations logged (create/read/update/delete/reveal/copy)
- [x] All team operations logged (invite/accept/remove/role-change)
- [ ] Logs include timestamp, user, IP, user agent
- [x] Logs filterable by action type, user, date range
- [ ] Logs exportable to CSV

---

### 📅 Day 15-17: .env Import/Export & UX Polish

#### Goals:

- [x] Bulk import from .env files
- [x] Search & filter (Cmd/Ctrl+K)
- [x] Settings page

**Success Criteria:**

- [x] User can import .env file (parse and preview)
- [x] User can select which secrets to import
- [x] Imported secrets are encrypted before upload
- [x] Cmd/Ctrl+K opens global search

---

### 📅 Day 18-21: Billing, Launch Prep & Polish

#### Goals:

- [x] Dodopayment billing integration
- [x] Plan limits enforcement
- [ ] Landing page
- [ ] Documentation site
- [ ] Final security audit
- [ ] Load testing

**Success Criteria:**

- [ ] User can upgrade to paid plan via Stripe
- [ ] Plan limits enforced (redirect to billing when exceeded)
- [ ] Landing page deployed
- [ ] Documentation site live
- [ ] All security checks pass
- [ ] Load test: 99th percentile < 500ms

new featuress:

1. genearte secret value (done)
2. free trial for 14 days only after next month subscription (done)
3. getting started guide on dashboard
   setup your first project
   setup you first secret
   invite teammates
   setup your account (cli features)
