# KeyVault Codebase Architecture Analysis

## 1. PROJECT STRUCTURE

### Directory Layout
```
/Users/rahul/Documents/projects/keyvault/
├── app/                           # Next.js 16 app router
│   ├── (auth)/                   # Auth-related routes (group)
│   │   ├── sign-in/page.tsx
│   │   ├── sign-up/page.tsx
│   │   ├── forgot-password/page.tsx
│   │   ├── reset-password/page.tsx
│   │   ├── verify-email/page.tsx
│   │   └── layout.tsx
│   ├── (onboarding)/             # Onboarding routes (group)
│   │   ├── onboarding/
│   │   │   ├── user-type/page.tsx        (Step 1)
│   │   │   ├── profile/page.tsx          (Step 2)
│   │   │   ├── master-password/page.tsx  (Step 3)
│   │   │   └── recovery-key/page.tsx     (Step 4)
│   │   └── layout.tsx
│   ├── (dashboard)/              # Dashboard routes (group)
│   │   ├── dashboard/page.tsx
│   │   └── layout.tsx
│   ├── api/                      # API routes
│   │   ├── auth/[...all]/route.ts          (Better Auth handler)
│   │   ├── auth/send-verification-email/
│   │   ├── user/status/route.ts
│   │   ├── onboarding/
│   │   │   ├── progress/route.ts
│   │   │   ├── complete/route.ts
│   │   │   ├── save-step1/route.ts
│   │   │   ├── save-step2/route.ts
│   │   │   ├── setup-master-password/route.ts
│   │   │   └── skip-step2/route.ts
│   │   └── vault/
│   │       ├── get-wrapped-key/route.ts
│   │       ├── needs-setup/route.ts
│   │       ├── unlock-failed/route.ts
│   │       └── unlock-success/route.ts
│   ├── page.tsx                  (Redirect to /dashboard or /sign-in)
│   ├── layout.tsx                (Root layout)
│   └── globals.css
├── components/
│   ├── ui/                       # shadcn/ui components
│   │   ├── button.tsx
│   │   ├── card.tsx
│   │   ├── checkbox.tsx
│   │   ├── dialog.tsx
│   │   ├── input.tsx
│   │   ├── input-otp.tsx
│   │   ├── label.tsx
│   │   ├── password-input.tsx
│   │   ├── progress.tsx
│   │   ├── radio-group.tsx
│   │   ├── select.tsx
│   │   ├── alert.tsx
│   │   ├── dropdown-menu.tsx
│   │   ├── separator.tsx
│   │   ├── tooltip.tsx
│   │   └── sonner.tsx
│   ├── onboarding/
│   │   ├── onboarding-progress.tsx     (4-step progress indicator)
│   │   └── password-strength-meter.tsx
│   ├── auth/
│   │   ├── email-otp-modal.tsx
│   │   └── otp-input.tsx
│   ├── dashboard/
│   │   └── unlock-vault-modal.tsx
│   ├── theme-provider.tsx
│   └── theme-toggle.tsx
├── lib/
│   ├── auth.ts                   (Better Auth configuration)
│   ├── auth-client.ts            (Client-side auth utilities)
│   ├── db.ts                     (Prisma client with Accelerate)
│   ├── email.ts
│   ├── email-templates.ts
│   ├── utils.ts
│   ├── crypto/
│   │   └── utils.ts              (Base64 conversion, password strength)
│   ├── vault/
│   │   └── session.ts            (SessionStorage-based vault session)
│   ├── onboarding/
│   │   ├── storage.ts            (sessionStorage utilities)
│   │   └── validation.ts         (Form validation + options)
│   └── generated/
│       └── prisma/               (Generated Prisma client)
├── prisma/
│   ├── schema.prisma             (Database models)
│   ├── migrations/               (Database migrations)
│   │   ├── 20251113210944_init
│   │   ├── 20251114033358_remove_provider_column
│   │   ├── 20251114223620_add_encryption_onboarding
│   │   └── 20251114233922_add_onboarding_progress_tracking
│   └── prisma.config.ts
├── public/
│   ├── kdf.worker.ts             (TypeScript source)
│   └── kdf.worker.js             (Compiled Web Worker)
├── package.json
├── tsconfig.json
├── next.config.ts
├── components.json               (shadcn config)
├── prisma.config.ts
├── proxy.ts                      (Middleware for auth routing)
├── postcss.config.mjs
├── eslint.config.mjs
├── bun.lock                      (Bun package manager)
└── plan.md                       (Product roadmap)
```

## 2. AUTHENTICATION & USER MANAGEMENT

### Authentication Framework: Better Auth

**Configuration** (`/lib/auth.ts`):
- **Provider**: Prisma adapter with PostgreSQL
- **Email/Password**: Enabled with email verification required
  - Min password: 8 chars
  - Max password: 128 chars
- **Social Providers**: Google + GitHub OAuth
- **Plugins**: Email OTP for sign-in, email verification, password reset
  - OTP length: 6 digits
  - OTP expiry: 10 minutes
  - Max attempts: 3
- **Session**: 
  - Expires: 7 days
  - Update age: 1 day
  - Cookie cache: 5 minutes
- **Rate Limiting**: 100 requests/minute (excludes `/get-session`)

### User Model (Prisma Schema)

**Core User Fields**:
```prisma
id            String   @id @default(cuid())
name          String   @default("")
email         String   @unique
emailVerified Boolean  @default(false)
image         String?
createdAt     DateTime @default(now())
updatedAt     DateTime @default(now()) @updatedAt
```

**Encryption & Vault Fields**:
```prisma
// Master password wrapping
wrappedVaultKey      String?  @db.Text  // Vault key encrypted with KEK
wrappedKeyIV         String?            // IV for AES-GCM wrapping (12 bytes, base64)
kdfAlgorithm         String   @default("PBKDF2-HMAC-SHA256")
kdfIterations        Int      @default(600000)  // OWASP 2023 recommended
kdfSalt              String?            // Salt for PBKDF2 (16 bytes, base64)
hasSetMasterPassword Boolean  @default(false)

// Recovery key fields
recoveryKeyHash           String?  // SHA-256 hash of recovery key
wrappedVaultKeyByRecovery String? @db.Text
wrappedKeyIVByRecovery    String?  // IV for recovery wrapping
```

**Onboarding Fields**:
```prisma
hasCompletedOnboarding Boolean @default(false)
onboardingStep         Int?    // 1, 2, 3, 4, or null (completed)
userType               String? // "solo" or "company"
primaryGoal            String? // Solo: main goal
apiKeyCount            String? // Solo: estimated key count
teamSizeRange          String? // Company: team size
userRole               String? // Company: user role
companyName            String?
teamSize               String?
role                   String?
useCase                String?
interestedIntegrations String? // JSON array
```

**Security Fields**:
```prisma
failedUnlockAttempts Int       @default(0)
lockedUntil          DateTime?
lastUnlockAt         DateTime?
```

**Related Models**:
- `accounts`: OAuth accounts (Google, GitHub)
- `sessions`: Auth sessions (managed by Better Auth)

### Session Management

**Authentication Session**:
- Managed by Better Auth via `better-auth.session_token` cookie
- 7-day expiry
- Automatically updated if used within 1 day

**Vault Session** (Client-side, SessionStorage):
- Separate from auth session
- Tracks if vault is unlocked
- Auto-lock after 30 minutes of inactivity
- Stored in: `keyvault-session` + `keyvault-vault-key`

**Activity Tracking**:
- Dashboard tracks mousemove, keydown, click events
- Updates `lastActivityAt` in vault session
- Prevents auto-lock while user is active

## 3. DATABASE SETUP

### Configuration
- **Provider**: PostgreSQL (Neon)
- **Connection**: Via connection string in `.env`
- **ORM**: Prisma 6.19.0 with Accelerate extension
- **Client**: Singleton pattern with caching on development

### Models
1. **User**: User accounts + encryption metadata
2. **Account**: OAuth provider accounts
3. **Session**: Auth sessions (managed by Better Auth)
4. **Verification**: Email OTP/verification tokens

### Migrations
```
20251113210944_init                     (Initial schema)
20251114033358_remove_provider_column   (OAuth cleanup)
20251114223620_add_encryption_onboarding (Vault encryption)
20251114233922_add_onboarding_progress_tracking (Onboarding fields)
```

### Key Setup Notes
```typescript
// From /lib/db.ts
const prisma = globalForPrisma.prisma || new PrismaClient().$extends(withAccelerate());
// Enables caching via Prisma Accelerate extension
```

## 4. CRYPTOGRAPHY IMPLEMENTATION

### Architecture: Client-Side Zero-Knowledge

**Web Worker** (`/public/kdf.worker.ts`):
- Runs PBKDF2 key derivation in separate thread (non-blocking UI)
- Handles master password encryption/decryption
- Never sends plaintext password to server

### Key Derivation & Wrapping

**During Setup (Onboarding Step 3)**:
1. Generate random materials:
   - `vaultKey` (32 bytes) - Random encryption key for secrets
   - `kdfSalt` (16 bytes) - Salt for PBKDF2
   - `iv` (12 bytes) - IV for AES-GCM wrapping

2. Derive KEK from master password:
   - Algorithm: PBKDF2-HMAC-SHA256
   - Iterations: 600,000 (OWASP 2023 recommended)
   - Salt: 16 bytes random
   - Output: 256-bit key

3. Wrap vault key:
   - Cipher: AES-256-GCM
   - AAD (Additional Authenticated Data): `user:{userId}` (prevents ciphertext substitution)
   - Store: `wrappedVaultKey`, `wrappedKeyIV`

4. Generate recovery key:
   - Format: 6 random words from 256-word list (NATO + BIP39)
   - Example: "ALPHA-BRAVO-CHARLIE-DELTA-ECHO-FOXTROT"
   - Hash: SHA-256 hash stored in DB
   - Wrapped copy: Same vault key wrapped with recovery-derived KEK

### During Vault Unlock (Dashboard)

1. User enters master password
2. Client sends to Web Worker:
   - Password
   - Wrapped vault key
   - IV, salt, KDF iterations
   - User ID

3. Worker derives same KEK from password
4. Worker unwraps vault key (or returns error if password wrong)
5. Unwrapped vault key stored in SessionStorage (tab-local)

### Recovery Key Alternative
- If user forgot master password, recovery key can unwrap vault
- Same PBKDF2 derivation with same salt
- Verified against SHA-256 hash in DB

### Security Properties
- **Server never sees**: Master password, vault key, secrets
- **Even with DB breach**: Encrypted materials unreadable without master password
- **AAD binding**: Prevents replay attacks on wrapped keys
- **6 word recovery**: Memorable, 2^48 entropy (~256 bits effective)

## 5. UI COMPONENTS

### shadcn/ui Components Installed
- **Form elements**: Input, Button, Label, Select, Radio Group, Checkbox
- **Containers**: Card, Alert, Dialog, Dropdown Menu
- **Indicators**: Progress bar, Tooltip
- **Styling**: Separator, OTP Input

### Custom Components
- `PasswordInput`: Input with show/hide password toggle
- `OnboardingProgress`: 4-step progress bar
- `PasswordStrengthMeter`: Visual password strength feedback
- `EmailOTPModal`: Modal for OTP entry (sign-in/sign-up)
- `UnlockVaultModal`: Vault unlock form with account lockout

### Form Handling
- **React Hook Form**: Not explicitly used (native React state)
- **Validation**: Custom utilities in `/lib/onboarding/validation.ts`
- **Styling**: Tailwind CSS 4 with shadcn color scheme

### Layouts
- **Auth Layout** (`(auth)/layout.tsx`):
  - Centered card design
  - Theme toggle (top-right)
  - Footer
  
- **Onboarding Layout** (`(onboarding)/layout.tsx`):
  - Centered with KeyVault logo
  - Progress indicator (4-step)
  - Theme toggle
  
- **Dashboard Layout** (`(dashboard)/layout.tsx`):
  - Header with logo and theme toggle
  - Main content area

## 6. ONBOARDING FLOW

### 4-Step Process

**Step 1: User Type Selection** (`/onboarding/user-type`)
- Radio choice: "Solo Developer" or "Company/Team"
- Saved to: DB + SessionStorage
- Validation: Required
- Marked as: `onboardingStep: 1`

**Step 2: Profile Information** (`/onboarding/profile`)
- **Solo path**:
  - Primary goal (dropdown): Personal Projects, Side Projects, Freelance, Indie Product, Learning
  - API key count (dropdown): <10, 10-25, 25-50, 50+
  - Interested integrations (checkboxes): GitHub Actions, Vercel, Docker, CI/CD, VS Code, Slack, Kubernetes
  
- **Company path**:
  - Company name (text input)
  - Team size (dropdown): Just me, 2-5, 6-10, 11-25, 26-50, 51+
  - User role (dropdown): Developer, DevOps, Security, Manager, CTO, Other
  - Primary use case (dropdown): Dev keys, Production, Team collab, Compliance, Multi-env, CI/CD
  - Interested integrations (checkboxes)

- Options: Skip (without validation) or Continue (requires primary fields)
- Saved to: DB + SessionStorage
- Marked as: `onboardingStep: 2`

**Step 3: Master Password Setup** (`/onboarding/master-password`)
- User sets master password
- Validation:
  - Min 8 characters
  - At least 1 uppercase letter
  - At least 1 number
- Shows password strength meter (Weak/Medium/Strong)
- Confirm password required
- Client-side:
  - Spawns Web Worker
  - Derives KEK, wraps vault key
  - Generates recovery key
- Server-side:
  - Saves encrypted materials
  - Idempotent (won't duplicate if retried)
- Marked as: `onboardingStep: 3`
- Recovery key stored in sessionStorage for next step

**Step 4: Recovery Key Display** (`/onboarding/recovery-key`)
- Shows plaintext recovery key (e.g., "ALPHA-BRAVO-...")
- Actions: Copy to clipboard, Download as .txt
- Storage recommendations shown
- Checkbox: "I have saved my recovery key..."
- Button: "Complete Setup" (requires checkbox)
- Server marks: `hasCompletedOnboarding: true`, `onboardingStep: null`
- Clears sessionStorage
- Redirects to `/dashboard`

### Redirects & Checks
- **Dashboard access**: Checks `hasCompletedOnboarding`
  - If false → Redirect to `/onboarding/user-type`
  - If true + vault locked → Show unlock modal
- **Back navigation**: Each step allows back except Step 1
- **Middleware** (`proxy.ts`): Routes protected by auth session + onboarding status

## 7. STATE MANAGEMENT

### Not Using Redux/Zustand
- Uses React built-in state (useState)
- SessionStorage for cross-page data persistence

### Data Persistence Layers

**SessionStorage** (Browser tab-local, cleared on tab close):
- `keyvault-session`: `{ isUnlocked: boolean, lastActivityAt: number }`
- `keyvault-vault-key`: Base64 vault key (decrypted from master password)
- `onboarding-{userId}-step{N}`: Step form data
- `onboarding-recovery-key`: Recovery key (Step 4)

**Cookies** (HTTP-only, managed by Better Auth):
- `better-auth.session_token`: Auth session token

**Database**:
- User profile, encrypted vault key, onboarding progress

### Query State
- No TanStack Query (React Query) - using native fetch
- No caching strategy (server returns fresh data each request)

## 8. BUILD CONFIGURATION

### Next.js Setup
```typescript
// next.config.ts
const nextConfig: NextConfig = {
  reactCompiler: true,  // Babel React Compiler enabled
};
```

### TypeScript
- Target: ES2017
- Strict mode enabled
- Path aliases: `@/*` = root directory
- Module resolution: bundler

### Tailwind CSS
- Version: 4 (with @tailwindcss/postcss)
- Base color: Neutral
- CSS variables: Enabled
- Integrated with shadcn/ui

### Package Manager
- Bun (lockfile: bun.lock)
- Dependencies: ~36 production packages

### Build Scripts
```json
{
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "eslint"
}
```

## 9. KEY FILES REFERENCE

### API Routes (796 total LOC)
- `auth/[...all]/route.ts` (4 LOC): Better Auth handler
- `vault/get-wrapped-key/route.ts` (75 LOC): Returns encrypted materials
- `vault/unlock-failed/route.ts` (89 LOC): Track failed unlock, lock account
- `onboarding/setup-master-password/route.ts` (95 LOC): Save encryption materials
- `onboarding/save-step2/route.ts` (123 LOC): Save profile data
- Other: Step 1 save, step 2 skip, progress check, completion, success tracking

### Critical Utilities
- `/lib/auth.ts`: Better Auth configuration (79 LOC)
- `/lib/crypto/utils.ts`: Password strength, validation (124 LOC)
- `/lib/vault/session.ts`: Vault unlock state management (124 LOC)
- `/lib/onboarding/validation.ts`: Form validation + options (166 LOC)
- `/lib/onboarding/storage.ts`: SessionStorage helpers (95 LOC)
- `/public/kdf.worker.ts`: Key derivation Web Worker (283 LOC)

### Pages
- Dashboard: 186 LOC
- Master Password: 235 LOC
- Recovery Key: 233 LOC
- User Type: 155 LOC
- Profile: ~250 LOC (estimated)

## 10. ENVIRONMENT CONFIGURATION

### Required .env Variables
```
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Better Auth
BETTER_AUTH_SECRET=<random-base64-32>
BETTER_AUTH_URL=http://localhost:3000

# Database
DATABASE_URL=postgresql://...

# OAuth
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...

# Email (GoDaddy SMTP)
SMTP_HOST=smtpout.secureserver.net
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=hello@keyvault.sh
SMTP_PASS=<password>
```

## 11. MIDDLEWARE & ROUTING

### Route Protection (`proxy.ts`)
- Public routes: `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`, `/verify-email`
- Auth routes redirect to dashboard if authenticated
- Protected routes redirect to sign-in if not authenticated
- Onboarding routes accessible only to authenticated users

### Root Page Redirect
- `/` redirects to `/dashboard` if authenticated
- `/` redirects to `/sign-in` if not authenticated

## 12. SECURITY ARCHITECTURE SUMMARY

### Zero-Knowledge Design
```
Client:
  [Master Password]
       ↓
  [PBKDF2 Derivation] (Web Worker)
       ↓
  [KEK Derived] → [Unwrap Vault Key]
       ↓
  [Vault Key in SessionStorage] → [Decrypt Secrets]

Server:
  [Encrypted Vault Key] ← [No access to KEK or passwords]
```

### Attack Surface Mitigation
- Master password never sent to server
- Vault key never transmitted unencrypted
- AAD binding prevents ciphertext substitution
- Rapid iteration (600k PBKDF2) resists brute force
- Recovery key isolated via separate KEK derivation
- Account lockout (5 min after 3 failed attempts)
- Session storage clears on tab close

## 13. DEPLOYMENT CONSIDERATIONS

### Current Stack
- Hosting: Next.js (serverless-ready)
- Database: Neon (PostgreSQL)
- Email: GoDaddy SMTP
- OAuth: Google & GitHub
- Encryption: Web Crypto API (browser native)

### Key Deployment Notes
- Web Worker (`kdf.worker.js`) served from `/public`
- Environment variables required for OAuth, database, email
- Database migrations must be run before deployment
- SessionStorage is browser-only (no server state for vault keys)

---

Generated: 2025-11-15
