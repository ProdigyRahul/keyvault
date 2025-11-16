# PRD: Day 5-7 Organization, Projects & Secret Management

## Introduction/Overview

**Feature Name:** Organization, Projects, Environments & Secret Management (Core MVP)
**Timeline:** Day 5-7 of 21-day MVP Sprint
**Owner:** Development Team
**Status:** FINAL - Ready for Implementation

This PRD implements the **core value proposition** of KeyVault: secure, zero-knowledge secret storage. Users will create organizations, projects, environments, and store their first encrypted secrets with client-side encryption.

**What This Is:**

- ✅ Organization creation with auto-generated vault key
- ✅ Project-level vault key hierarchy (best practice security)
- ✅ Multi-environment support (Development, Staging, Production, Custom)
- ✅ Secret CRUD with AES-GCM + AAD binding
- ✅ .env file import with smart parsing
- ✅ Project soft-delete with 30-day recovery
- ✅ Modern dashboard UI with sidebar, tables, modals
- ✅ Client-side search and filtering

**What This Is NOT:**

- ❌ Team collaboration/invites (Day 8-10) - But UI placeholders for company users
- ❌ Audit logging (deferred, out of scope)
- ❌ Secret sharing/expiry/tags (future features)
- ❌ CLI tool (Phase 2)
- ❌ Billing/Stripe (Day 18-21)

**Security Promise:** Your secrets are encrypted client-side with a project vault key that derives from your organization vault key, which derives from your personal vault key, which is unlocked by your master password. **We cannot see your secrets.**

---

## Goals

1. **Organization Management:** Auto-create default organization after onboarding, support multiple orgs per user
2. **Project-Level Encryption:** Each project has its own vault key wrapped by org vault key (best practice isolation)
3. **Multi-Environment Support:** Development, Staging, Production, and custom environments with color coding
4. **Zero-Knowledge Secret Storage:** Client-side AES-GCM-256 encryption with AAD binding
5. **Developer Experience:** .env file import, 1-click copy, search/filter, responsive UI
6. **Modern Dashboard:** Shadcn sidebar, org switcher, data tables, responsive design
7. **Soft Delete:** Archive projects for 30 days before permanent deletion
8. **State Management:** TanStack Query for server state, React Hook Form + Zod for forms

---

## User Stories

### Primary User Stories

**US-1: Auto-Create Default Organization**

- **As a** user who just completed onboarding
- **I want** my first organization to be automatically created
- **So that** I can immediately start adding secrets without setup friction

**Acceptance Criteria:**

- [ ] After completing onboarding (Step 4: Recovery Key), system creates default organization
- [ ] Org name is Company Name (if userType === "company") or "FirstName's Workspace" (if userType === "solo")
- [ ] Organization vault key is generated client-side and wrapped with user's personal vault key
- [ ] Default project "My First Project" is auto-created with project vault key
- [ ] User is redirected to dashboard showing their new organization
- [ ] No manual org creation step required for first-time users

---

**US-2: Create Additional Organizations**

- **As a** user
- **I want to** create multiple organizations
- **So that** I can separate personal, work, and client projects

**Acceptance Criteria:**

- [ ] User can click "Create Organization" from org switcher
- [ ] Modal prompts for organization name (3-50 chars, alphanumeric + spaces)
- [ ] Organization vault key generated client-side, wrapped with personal vault key
- [ ] New org appears in org switcher dropdown
- [ ] User is switched to new organization immediately
- [ ] No limit on number of organizations

---

**US-3: Switch Between Organizations**

- **As a** user with multiple organizations
- **I want to** quickly switch contexts
- **So that** I can manage secrets across different orgs

**Acceptance Criteria:**

- [ ] Org switcher dropdown in sidebar header (shadcn Select component)
- [ ] Shows current org name with icon
- [ ] Dropdown lists all user's organizations
- [ ] Clicking an org switches entire dashboard context
- [ ] Project list updates to show selected org's projects
- [ ] Org switch is instant (no page reload)

---

**US-4: Create Project with Environment Selection**

- **As a** user
- **I want to** create a project and choose its environments
- **So that** I can organize secrets by deployment stage

**Acceptance Criteria:**

- [ ] "Create Project" button in dashboard
- [ ] Modal with form: Project name (required, 3-50 chars), Description (optional, 0-200 chars)
- [ ] Environment selection checkboxes: Development (blue), Staging (yellow), Production (red)
- [ ] Option to add custom environment (name + color picker using shadcn)
- [ ] Project vault key generated client-side, wrapped with org vault key
- [ ] Project appears in project list immediately
- [ ] If no environments selected, show validation error

---

**US-5: Add Secret to Project**

- **As a** user
- **I want to** add a secret key-value pair
- **So that** I can securely store API keys and credentials

**Acceptance Criteria:**

- [ ] "Add Secret" button in project detail page
- [ ] Modal with form: Key (uppercase, A-Z0-9\_, 1-50 chars, must start with letter), Value (max 10KB UTF-8), Environment (dropdown)
- [ ] Client-side validation enforces key format
- [ ] Secret value encrypted with project vault key + AAD binding before sending to server
- [ ] Server receives only encrypted blob + IV
- [ ] Secret appears in table immediately (value masked: `***********`)
- [ ] Success toast: "SECRET_KEY added to Development"

---

**US-6: Import Secrets from .env File**

- **As a** user
- **I want to** paste my .env file contents
- **So that** I can bulk import multiple secrets quickly

**Acceptance Criteria:**

- [ ] "Import .env" button in project detail (when no secrets exist)
- [ ] Modal with textarea for pasting .env contents
- [ ] Parser extracts key-value pairs, ignores comments (`#`) and empty lines
- [ ] Preview table shows parsed secrets with validation errors highlighted
- [ ] User can edit keys/values in preview, remove rows
- [ ] Environment selector applies to all imported secrets
- [ ] "Save X Secrets" button encrypts and uploads all valid secrets
- [ ] Invalid secrets (bad key format) show inline error, can't be saved

---

**US-7: Reveal Secret Value**

- **As a** user
- **I want to** decrypt and view a secret's value
- **So that** I can verify or use the credential

**Acceptance Criteria:**

- [ ] Eye icon button next to each secret in table
- [ ] Clicking eye icon fetches encrypted value from server
- [ ] Client-side decryption with project vault key + AAD verification
- [ ] Value displays in place (replaces `***********` with plaintext)
- [ ] Eye icon becomes "Eye Off" icon
- [ ] Clicking again hides value (back to `***********`)
- [ ] If decryption fails (tampering/wrong AAD), show error toast

---

**US-8: Copy Secret Without Revealing**

- **As a** user
- **I want to** copy a secret to clipboard in one click
- **So that** I can paste it into my terminal without revealing it on screen

**Acceptance Criteria:**

- [ ] Copy icon button next to each secret
- [ ] Clicking copy fetches encrypted value, decrypts client-side, copies plaintext to clipboard
- [ ] Success toast: "SECRET_KEY copied to clipboard"
- [ ] Secret value never displayed on screen during copy
- [ ] Clipboard is cleared after 60 seconds (security best practice)

---

**US-9: Edit Secret Value**

- **As a** user
- **I want to** update a secret's value
- **So that** I can rotate credentials

**Acceptance Criteria:**

- [ ] "Edit" option in secret's 3-dot dropdown menu
- [ ] Modal pre-fills secret key (read-only) and environment
- [ ] User enters new value (max 10KB)
- [ ] New value encrypted client-side, sent to server
- [ ] `updatedAt` timestamp updated
- [ ] Table shows new "Updated At" time

---

**US-10: Delete Secret**

- **As a** user
- **I want to** permanently delete a secret
- **So that** I can remove unused credentials

**Acceptance Criteria:**

- [ ] "Delete" option in secret's 3-dot dropdown menu
- [ ] Confirmation dialog: "Are you sure? This cannot be undone."
- [ ] If confirmed, secret deleted from database
- [ ] Secret removed from table immediately
- [ ] Success toast: "SECRET_KEY deleted"

---

**US-11: Search and Filter Secrets**

- **As a** user
- **I want to** search secrets by name and filter by environment
- **So that** I can quickly find the credential I need

**Acceptance Criteria:**

- [ ] Search input above secret table (magnifying glass icon)
- [ ] Typing filters secrets client-side by key name (case-insensitive)
- [ ] Environment filter dropdown (All, Development, Staging, Production, Custom)
- [ ] Filters combine (search + environment)
- [ ] "X secrets found" counter updates
- [ ] Clearing search shows all secrets

---

**US-12: Archive/Restore Projects**

- **As a** user
- **I want to** archive projects I'm no longer using
- **So that** my dashboard stays organized

**Acceptance Criteria:**

- [ ] "Archive" option in project's 3-dot dropdown menu
- [ ] Confirmation dialog with warning about 30-day deletion
- [ ] Archived project moves to "Archived" tab in dashboard
- [ ] Archived projects show "Restore" and "Delete Forever" buttons
- [ ] Restore moves project back to active list
- [ ] After 30 days, system auto-deletes permanently (cron job, future)
- [ ] For MVP: Manual "Delete Forever" button

---

### Secondary User Stories

**US-13: Customize Environment Colors**

- **As a** user creating a custom environment
- **I want to** choose a color for visual distinction
- **So that** I can quickly identify environments in the UI

**Acceptance Criteria:**

- [ ] Color picker in "Create Environment" modal (shadcn color picker or simple preset)
- [ ] Preview shows environment badge with selected color
- [ ] Color stored as hex code in database
- [ ] Environment badges in secret table use custom colors

---

**US-14: Company Users See Team Invite Placeholder (UI Only)**

- **As a** company user (userType === "company")
- **I want to** see a "Team" section in sidebar
- **So that** I know team features are coming

**Acceptance Criteria:**

- [ ] If userType === "company", show "Team" tab in sidebar
- [ ] Clicking shows placeholder: "Team collaboration coming soon!"
- [ ] "Invite Team" button is disabled with tooltip: "Available in next release"
- [ ] Solo users (`userType === "solo"`) do not see Team tab

---

## Functional Requirements

### FR-1: Database Schema Extension

**Requirement:** Add Organization, UserVaultKey, Project, Environment, Secret models to Prisma schema

**File:** `prisma/schema.prisma`

**New Models:**

```prisma
// ============================================
// DAY 5-7: ORGANIZATION & SECRET MANAGEMENT
// ============================================

model Organization {
  id        String   @id @default(cuid())
  name      String   // e.g., "My Company", "John's Workspace"
  ownerId   String   // FK to User
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  // Relations
  owner         User                  @relation("OwnedOrganizations", fields: [ownerId], references: [id], onDelete: Cascade)
  members       OrganizationMember[]
  userVaultKeys UserVaultKey[]
  projects      Project[]

  @@index([ownerId])
}

model OrganizationMember {
  id             String   @id @default(cuid())
  organizationId String
  userId         String
  role           String/Enum   @default("MEMBER") // "OWNER", "ADMIN", "MEMBER"

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  // Relations
  organization Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  user         User         @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([organizationId, userId])
  @@index([userId])
  @@index([organizationId])
}

model UserVaultKey {
  id              String   @id @default(cuid())
  userId          String
  organizationId  String

  // Zero-knowledge: Org vault key wrapped with user's personal vault key
  wrappedVaultKey String   @db.Text // Encrypted with user's personal vault key
  wrappedKeyIV    String   // 12 bytes, base64

  // KDF params (for future migration/re-wrapping)
  kdfSalt       String
  kdfAlgorithm  String   @default("PBKDF2-HMAC-SHA256")
  kdfIterations Int      @default(600000)

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  // Relations
  user         User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  organization Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)

  @@unique([userId, organizationId])
  @@index([userId])
  @@index([organizationId])
}

model Project {
  id             String   @id @default(cuid())
  name           String   // e.g., "My First Project", "Production API"
  description    String?  @db.Text
  organizationId String

  // Project-level vault key (best practice isolation)
  wrappedProjectVaultKey   String @db.Text // Encrypted with org vault key
  wrappedProjectVaultKeyIV String // 12 bytes, base64

  // Soft delete
  isArchived Boolean   @default(false)
  archivedAt DateTime?

  createdById String
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  // Relations
  organization Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  createdBy    User         @relation("CreatedProjects", fields: [createdById], references: [id])
  environments Environment[]
  secrets      Secret[]

  @@index([organizationId])
  @@index([createdById])
  @@index([isArchived])
}

model Environment {
  id        String   @id @default(cuid())
  name      String   // "Development", "Staging", "Production", "Custom Name"
  color     String   @default("#3b82f6") // Hex color for badge
  projectId String

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  // Relations
  project Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  secrets Secret[]

  @@unique([projectId, name]) // Prevent duplicate env names per project
  @@index([projectId])
}

model Secret {
  id             String   @id @default(cuid())
  key            String   // e.g., "STRIPE_API_KEY" (uppercase, A-Z0-9_, max 50 chars)

  // Zero-knowledge encryption
  encryptedValue String   @db.Text // AES-GCM encrypted with project vault key
  encryptedValueIV String // 12 bytes, base64 (unique per secret)

  projectId     String
  environmentId String

  createdById String
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  lastAccessedAt DateTime? // Track when secret was last revealed

  // Relations
  project     Project      @relation(fields: [projectId], references: [id], onDelete: Cascade)
  environment Environment  @relation(fields: [environmentId], references: [id], onDelete: Cascade)
  createdBy   User         @relation("CreatedSecrets", fields: [createdById], references: [id])

  @@unique([projectId, environmentId, key]) // Prevent duplicate keys per project+env
  @@index([projectId])
  @@index([environmentId])
  @@index([createdById])
}

// Update User model with new relations
model User {
  // ... existing fields from Day 1-4 ...

  // New relations for Day 5-7
  ownedOrganizations      Organization[]       @relation("OwnedOrganizations")
  organizationMemberships OrganizationMember[]
  userVaultKeys           UserVaultKey[]
  createdProjects         Project[]            @relation("CreatedProjects")
  createdSecrets          Secret[]             @relation("CreatedSecrets")
}
```

**Migration Steps:**

```bash
# 1. Update schema
bunx prisma migrate dev --name add_organizations_projects_secrets

# 2. Generate Prisma client
bunx prisma generate

# 3. Verify in Prisma Studio
bunx prisma studio
```

---

### FR-2: Cryptography Architecture (3-Layer Key Hierarchy)

**Requirement:** Implement project-level vault keys for security isolation

**Key Hierarchy:**

```
Master Password (user memorizes, never sent to server)
    ↓ PBKDF2 (600k iterations)
Personal Vault Key (32 bytes, SessionStorage after unlock)
    ↓ AES-GCM Wrapping
Organization Vault Key (32 bytes, database encrypted)
    ↓ AES-GCM Wrapping
Project Vault Key (32 bytes, database encrypted)
    ↓ AES-GCM Encryption + AAD
Secrets (database encrypted, unique IV per secret)
```

**Why Project-Level Keys? (Best Practice)**

1. **Security Isolation:** Compromising one project doesn't expose all secrets
2. **Granular Access Control:** Future feature - grant access per project
3. **Key Rotation:** Can rotate project key without re-encrypting all org secrets
4. **Compliance:** Meets security standards for multi-tenant systems

**AAD Binding Format:**

```typescript
const aad = `org:${orgId}:project:${projectId}:env:${envId}:secret:${secretId}`;
```

**Why This AAD?**

- Prevents moving encrypted secret to different org/project/env
- Detects tampering if metadata changes
- Binds ciphertext to exact context

---

### FR-3: Organization Creation & Vault Key Generation

**File:** `lib/organizations/crypto.ts` (NEW)

```typescript
/**
 * Generate organization vault key and wrap it with user's personal vault key
 *
 * @param personalVaultKey - Base64 unwrapped personal vault key from SessionStorage
 * @param userId - Current user ID (for AAD binding)
 * @returns Wrapped org vault key, IV, and plaintext org vault key (for immediate use)
 */
export async function generateOrgVaultKey(
  personalVaultKey: string,
  userId: string
): Promise<{
  orgVaultKey: string; // Base64 plaintext (store in SessionStorage)
  wrappedOrgVaultKey: string; // Base64 wrapped (store in DB)
  wrappedOrgVaultKeyIV: string; // Base64 IV (store in DB)
}> {
  const enc = new TextEncoder();

  // 1. Generate random 256-bit org vault key
  const orgVaultKeyBuffer = crypto.getRandomValues(new Uint8Array(32));

  // 2. Generate IV for wrapping
  const iv = crypto.getRandomValues(new Uint8Array(12));

  // 3. Import personal vault key
  const personalKey = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(personalVaultKey),
    "AES-GCM",
    false,
    ["encrypt"]
  );

  // 4. Wrap org vault key with AAD binding
  const aad = enc.encode(`user:${userId}:orgVaultKey`);
  const wrappedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    personalKey,
    orgVaultKeyBuffer
  );

  return {
    orgVaultKey: arrayBufferToBase64(orgVaultKeyBuffer),
    wrappedOrgVaultKey: arrayBufferToBase64(wrappedBuffer),
    wrappedOrgVaultKeyIV: arrayBufferToBase64(iv),
  };
}

/**
 * Unwrap organization vault key (used when switching organizations)
 */
export async function unwrapOrgVaultKey(
  wrappedOrgVaultKey: string,
  wrappedOrgVaultKeyIV: string,
  personalVaultKey: string,
  userId: string
): Promise<string> {
  const enc = new TextEncoder();

  const personalKey = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(personalVaultKey),
    "AES-GCM",
    false,
    ["decrypt"]
  );

  const aad = enc.encode(`user:${userId}:orgVaultKey`);
  const unwrappedBuffer = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: base64ToArrayBuffer(wrappedOrgVaultKeyIV),
      additionalData: aad,
    },
    personalKey,
    base64ToArrayBuffer(wrappedOrgVaultKey)
  );

  return arrayBufferToBase64(new Uint8Array(unwrappedBuffer));
}
```

---

### FR-4: Project Vault Key Generation

**File:** `lib/projects/crypto.ts` (NEW)

```typescript
/**
 * Generate project vault key and wrap it with org vault key
 */
export async function generateProjectVaultKey(
  orgVaultKey: string,
  orgId: string,
  projectId: string
): Promise<{
  projectVaultKey: string; // Base64 plaintext (for encrypting secrets immediately)
  wrappedProjectVaultKey: string; // Base64 wrapped (store in DB)
  wrappedProjectVaultKeyIV: string; // Base64 IV (store in DB)
}> {
  const enc = new TextEncoder();

  const projectVaultKeyBuffer = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const orgKey = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(orgVaultKey),
    "AES-GCM",
    false,
    ["encrypt"]
  );

  const aad = enc.encode(`org:${orgId}:project:${projectId}:projectVaultKey`);
  const wrappedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    orgKey,
    projectVaultKeyBuffer
  );

  return {
    projectVaultKey: arrayBufferToBase64(projectVaultKeyBuffer),
    wrappedProjectVaultKey: arrayBufferToBase64(wrappedBuffer),
    wrappedProjectVaultKeyIV: arrayBufferToBase64(iv),
  };
}

/**
 * Unwrap project vault key (used when accessing project secrets)
 */
export async function unwrapProjectVaultKey(
  wrappedProjectVaultKey: string,
  wrappedProjectVaultKeyIV: string,
  orgVaultKey: string,
  orgId: string,
  projectId: string
): Promise<string> {
  const enc = new TextEncoder();

  const orgKey = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(orgVaultKey),
    "AES-GCM",
    false,
    ["decrypt"]
  );

  const aad = enc.encode(`org:${orgId}:project:${projectId}:projectVaultKey`);
  const unwrappedBuffer = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: base64ToArrayBuffer(wrappedProjectVaultKeyIV),
      additionalData: aad,
    },
    orgKey,
    base64ToArrayBuffer(wrappedProjectVaultKey)
  );

  return arrayBufferToBase64(new Uint8Array(unwrappedBuffer));
}
```

---

### FR-5: Secret Encryption & Decryption

**File:** `lib/secrets/crypto.ts` (NEW)

```typescript
/**
 * Encrypt secret value with project vault key + AAD binding
 */
export async function encryptSecret(
  secretValue: string,
  projectVaultKey: string,
  metadata: {
    orgId: string;
    projectId: string;
    envId: string;
    secretId: string;
  }
): Promise<{
  encryptedValue: string; // Base64
  encryptedValueIV: string; // Base64
}> {
  const enc = new TextEncoder();

  // 1. Generate unique IV per secret
  const iv = crypto.getRandomValues(new Uint8Array(12));

  // 2. Import project vault key
  const key = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(projectVaultKey),
    "AES-GCM",
    false,
    ["encrypt"]
  );

  // 3. Create AAD binding
  const aad = enc.encode(
    `org:${metadata.orgId}:project:${metadata.projectId}:env:${metadata.envId}:secret:${metadata.secretId}`
  );

  // 4. Encrypt value
  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    key,
    enc.encode(secretValue)
  );

  return {
    encryptedValue: arrayBufferToBase64(encryptedBuffer),
    encryptedValueIV: arrayBufferToBase64(iv),
  };
}

/**
 * Decrypt secret value with AAD verification
 */
export async function decryptSecret(
  encryptedValue: string,
  encryptedValueIV: string,
  projectVaultKey: string,
  metadata: {
    orgId: string;
    projectId: string;
    envId: string;
    secretId: string;
  }
): Promise<string> {
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const key = await crypto.subtle.importKey(
    "raw",
    base64ToArrayBuffer(projectVaultKey),
    "AES-GCM",
    false,
    ["decrypt"]
  );

  const aad = enc.encode(
    `org:${metadata.orgId}:project:${metadata.projectId}:env:${metadata.envId}:secret:${metadata.secretId}`
  );

  try {
    const decryptedBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: base64ToArrayBuffer(encryptedValueIV),
        additionalData: aad,
      },
      key,
      base64ToArrayBuffer(encryptedValue)
    );

    return dec.decode(decryptedBuffer);
  } catch (error) {
    throw new Error("Decryption failed: Invalid key or tampered ciphertext");
  }
}
```

**Security Note:** The `try-catch` in `decryptSecret` is critical. If AAD doesn't match or ciphertext is tampered, Web Crypto API throws an error. Always catch and show user-friendly error.

---

### FR-6: .env File Parser

**File:** `lib/secrets/env-parser.ts` (NEW)

```typescript
export interface ParsedSecret {
  key: string;
  value: string;
  isValid: boolean;
  error?: string;
}

/**
 * Parse .env file contents into key-value pairs
 * Ignores comments, empty lines, and validates key format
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
      // Invalid format - skip or warn
      continue;
    }

    const [, rawKey, rawValue] = match;

    // Convert key to uppercase
    const key = rawKey.toUpperCase();

    // Remove surrounding quotes from value if present
    let value = rawValue.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    // Validate key format
    const validation = validateSecretKey(key);

    secrets.push({
      key,
      value,
      isValid: validation.isValid,
      error: validation.error,
    });
  }

  return secrets;
}

/**
 * Validate secret key format
 */
export function validateSecretKey(key: string): {
  isValid: boolean;
  error?: string;
} {
  // Must start with letter
  if (!/^[A-Z]/.test(key)) {
    return { isValid: false, error: "Key must start with a letter" };
  }

  // Only A-Z, 0-9, underscore
  if (!/^[A-Z0-9_]+$/.test(key)) {
    return { isValid: false, error: "Key can only contain A-Z, 0-9, and _" };
  }

  // Length 1-50
  if (key.length < 1 || key.length > 50) {
    return { isValid: false, error: "Key must be 1-50 characters" };
  }

  return { isValid: true };
}

/**
 * Validate secret value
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
```

**Example .env Content:**

```env
# Database
DATABASE_URL=postgresql://localhost:5432/mydb
DB_PASSWORD=super_secret_123

# API Keys
STRIPE_API_KEY=sk_test_1234567890abcdef
STRIPE_WEBHOOK_SECRET=whsec_abcdefghijklmnop

# AWS
AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE
AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY

# Empty lines and comments are ignored
```

**Parsed Output:**

```javascript
[
  {
    key: "DATABASE_URL",
    value: "postgresql://localhost:5432/mydb",
    isValid: true,
  },
  { key: "DB_PASSWORD", value: "super_secret_123", isValid: true },
  { key: "STRIPE_API_KEY", value: "sk_test_1234567890abcdef", isValid: true },
  // ... etc
];
```

---

### FR-7: API Routes (RESTful Design)

#### API Route: Create Default Organization After Onboarding

**File:** `app/api/organizations/create-default/route.ts` (NEW)

```typescript
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // 1. Check if user already has default org (idempotent)
    const existingOrg = await prisma.organization.findFirst({
      where: { ownerId: session.user.id },
    });

    if (existingOrg) {
      return NextResponse.json({
        success: true,
        alreadyExists: true,
        organizationId: existingOrg.id,
      });
    }

    // 2. Get user info for org name
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        name: true,
        userType: true,
        companyName: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // 3. Determine org name
    let orgName: string;
    if (user.userType === "company" && user.companyName) {
      orgName = user.companyName;
    } else {
      const firstName = user.name?.split(" ")[0] || "User";
      orgName = `${firstName}'s Workspace`;
    }

    // 4. Receive wrapped org vault key from client
    const body = await request.json();
    const { wrappedOrgVaultKey, wrappedOrgVaultKeyIV, kdfSalt } = body;

    if (!wrappedOrgVaultKey || !wrappedOrgVaultKeyIV || !kdfSalt) {
      return NextResponse.json(
        { error: "Missing encrypted vault key or KDF params" },
        { status: 400 }
      );
    }

    // 5. Create organization and user vault key in transaction
    const organization = await prisma.$transaction(async (tx) => {
      // Create organization
      const org = await tx.organization.create({
        data: {
          name: orgName,
          ownerId: session.user.id,
        },
      });

      // Create organization membership for owner
      await tx.organizationMember.create({
        data: {
          organizationId: org.id,
          userId: session.user.id,
          role: "OWNER",
        },
      });

      // Create user vault key entry (wrapped org vault key)
      await tx.userVaultKey.create({
        data: {
          userId: session.user.id,
          organizationId: org.id,
          wrappedVaultKey: wrappedOrgVaultKey,
          wrappedKeyIV: wrappedOrgVaultKeyIV,
          kdfSalt,
          kdfAlgorithm: "PBKDF2-HMAC-SHA256",
          kdfIterations: 600000,
        },
      });

      return org;
    });

    // 7. Create default project "My First Project" (if requested)
    // Project creation will be separate API call with wrappedProjectVaultKey

    return NextResponse.json({
      success: true,
      organization: {
        id: organization.id,
        name: organization.name,
      },
    });
  } catch (error) {
    console.error("Create default organization error:", error);
    return NextResponse.json(
      { error: "Failed to create organization" },
      { status: 500 }
    );
  }
}
```

---

#### API Route: Create Project

**File:** `app/api/projects/create/route.ts` (NEW)

```typescript
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { z } from "zod";

const createProjectSchema = z.object({
  organizationId: z.string().cuid(),
  name: z.string().min(3).max(50),
  description: z.string().max(200).optional(),
  wrappedProjectVaultKey: z.string(),
  wrappedProjectVaultKeyIV: z.string(),
  environments: z
    .array(
      z.object({
        name: z.string().min(1).max(30),
        color: z.string().regex(/^#[0-9A-Fa-f]{6}$/), // Hex color
      })
    )
    .min(1, "At least one environment is required"),
});

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const validation = createProjectSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", errors: validation.error.errors },
        { status: 400 }
      );
    }

    const data = validation.data;

    // Check user is member of organization
    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: data.organizationId,
          userId: session.user.id,
        },
      },
    });

    if (!membership) {
      return NextResponse.json(
        { error: "Not a member of this organization" },
        { status: 403 }
      );
    }

    // Create project with environments in transaction
    const project = await prisma.$transaction(async (tx) => {
      const newProject = await tx.project.create({
        data: {
          name: data.name,
          description: data.description,
          organizationId: data.organizationId,
          wrappedProjectVaultKey: data.wrappedProjectVaultKey,
          wrappedProjectVaultKeyIV: data.wrappedProjectVaultKeyIV,
          createdById: session.user.id,
        },
      });

      // Create environments
      await tx.environment.createMany({
        data: data.environments.map((env) => ({
          name: env.name,
          color: env.color,
          projectId: newProject.id,
        })),
      });

      return newProject;
    });

    return NextResponse.json({
      success: true,
      project: {
        id: project.id,
        name: project.name,
      },
    });
  } catch (error) {
    console.error("Create project error:", error);
    return NextResponse.json(
      { error: "Failed to create project" },
      { status: 500 }
    );
  }
}
```

---

#### API Route: Create Secret

**File:** `app/api/secrets/create/route.ts` (NEW)

```typescript
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { z } from "zod";

const createSecretSchema = z.object({
  projectId: z.string().cuid(),
  environmentId: z.string().cuid(),
  key: z.string().regex(/^[A-Z][A-Z0-9_]{0,49}$/, "Invalid key format"),
  encryptedValue: z.string(),
  encryptedValueIV: z.string(),
});

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const validation = createSecretSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", errors: validation.error.errors },
        { status: 400 }
      );
    }

    const data = validation.data;

    // Check user has access to project
    const project = await prisma.project.findFirst({
      where: {
        id: data.projectId,
        organization: {
          members: {
            some: { userId: session.user.id },
          },
        },
      },
    });

    if (!project) {
      return NextResponse.json(
        { error: "Project not found or access denied" },
        { status: 403 }
      );
    }

    // Check for duplicate key in same project+environment
    const existingSecret = await prisma.secret.findUnique({
      where: {
        projectId_environmentId_key: {
          projectId: data.projectId,
          environmentId: data.environmentId,
          key: data.key,
        },
      },
    });

    if (existingSecret) {
      return NextResponse.json(
        { error: `Secret ${data.key} already exists in this environment` },
        { status: 409 }
      );
    }

    // Create secret
    const secret = await prisma.secret.create({
      data: {
        key: data.key,
        encryptedValue: data.encryptedValue,
        encryptedValueIV: data.encryptedValueIV,
        projectId: data.projectId,
        environmentId: data.environmentId,
        createdById: session.user.id,
      },
    });

    return NextResponse.json({
      success: true,
      secret: {
        id: secret.id,
        key: secret.key,
        environmentId: secret.environmentId,
      },
    });
  } catch (error) {
    console.error("Create secret error:", error);
    return NextResponse.json(
      { error: "Failed to create secret" },
      { status: 500 }
    );
  }
}
```

---

#### API Route: Bulk Import Secrets

**File:** `app/api/secrets/bulk-import/route.ts` (NEW)

```typescript
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { z } from "zod";

const bulkImportSchema = z.object({
  projectId: z.string().cuid(),
  environmentId: z.string().cuid(),
  secrets: z
    .array(
      z.object({
        id: z.string().cuid(), // Client-generated ID (used in AAD)
        key: z.string().regex(/^[A-Z][A-Z0-9_]{0,49}$/),
        encryptedValue: z.string(),
        encryptedValueIV: z.string(),
      })
    )
    .min(1),
});

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const validation = bulkImportSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", errors: validation.error.errors },
        { status: 400 }
      );
    }

    const data = validation.data;

    // Check access
    const project = await prisma.project.findFirst({
      where: {
        id: data.projectId,
        organization: {
          members: {
            some: { userId: session.user.id },
          },
        },
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Check for duplicates
    const existingSecrets = await prisma.secret.findMany({
      where: {
        projectId: data.projectId,
        environmentId: data.environmentId,
        key: {
          in: data.secrets.map((s) => s.key),
        },
      },
      select: { key: true },
    });

    const existingKeys = new Set(existingSecrets.map((s) => s.key));
    const newSecrets = data.secrets.filter((s) => !existingKeys.has(s.key));

    if (newSecrets.length === 0) {
      return NextResponse.json(
        { error: "All secrets already exist" },
        { status: 409 }
      );
    }

    // Bulk create with client-provided IDs
    const result = await prisma.secret.createMany({
      data: newSecrets.map((secret) => ({
        id: secret.id, // Use client-generated ID (matches AAD binding)
        key: secret.key,
        encryptedValue: secret.encryptedValue,
        encryptedValueIV: secret.encryptedValueIV,
        projectId: data.projectId,
        environmentId: data.environmentId,
        createdById: session.user.id,
      })),
    });

    return NextResponse.json({
      success: true,
      imported: result.count,
      skipped: data.secrets.length - result.count,
      skippedKeys: Array.from(existingKeys),
    });
  } catch (error) {
    console.error("Bulk import error:", error);
    return NextResponse.json(
      { error: "Failed to import secrets" },
      { status: 500 }
    );
  }
}
```

---

#### API Route: Get Secret (for Decryption)

**File:** `app/api/secrets/[secretId]/route.ts` (NEW)

```typescript
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

export async function GET(
  request: NextRequest,
  { params }: { params: { secretId: string } }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const secret = await prisma.secret.findFirst({
      where: {
        id: params.secretId,
        project: {
          organization: {
            members: {
              some: { userId: session.user.id },
            },
          },
        },
      },
      select: {
        id: true,
        key: true,
        encryptedValue: true,
        encryptedValueIV: true,
        projectId: true,
        environmentId: true,
        project: {
          select: {
            organizationId: true,
          },
        },
      },
    });

    if (!secret) {
      return NextResponse.json(
        { error: "Secret not found or access denied" },
        { status: 404 }
      );
    }

    // Update lastAccessedAt
    await prisma.secret.update({
      where: { id: params.secretId },
      data: { lastAccessedAt: new Date() },
    });

    return NextResponse.json({
      id: secret.id,
      key: secret.key,
      encryptedValue: secret.encryptedValue,
      encryptedValueIV: secret.encryptedValueIV,
      metadata: {
        orgId: secret.project.organizationId,
        projectId: secret.projectId,
        envId: secret.environmentId,
        secretId: secret.id,
      },
    });
  } catch (error) {
    console.error("Get secret error:", error);
    return NextResponse.json(
      { error: "Failed to fetch secret" },
      { status: 500 }
    );
  }
}

// Update secret
export async function PUT(
  request: NextRequest,
  { params }: { params: { secretId: string } }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { encryptedValue, encryptedValueIV } = body;

    if (!encryptedValue || !encryptedValueIV) {
      return NextResponse.json(
        { error: "Missing encrypted value" },
        { status: 400 }
      );
    }

    // Get current secret
    const currentSecret = await prisma.secret.findFirst({
      where: {
        id: params.secretId,
        project: {
          organization: {
            members: {
              some: { userId: session.user.id },
            },
          },
        },
      },
    });

    if (!currentSecret) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Update secret with new value
    await prisma.secret.update({
      where: { id: params.secretId },
      data: {
        encryptedValue,
        encryptedValueIV,
        updatedAt: new Date(),
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update secret error:", error);
    return NextResponse.json(
      { error: "Failed to update secret" },
      { status: 500 }
    );
  }
}

// Delete secret
export async function DELETE(
  request: NextRequest,
  { params }: { params: { secretId: string } }
) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const secret = await prisma.secret.findFirst({
      where: {
        id: params.secretId,
        project: {
          organization: {
            members: {
              some: { userId: session.user.id },
            },
          },
        },
      },
    });

    if (!secret) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Delete secret
    await prisma.secret.delete({
      where: { id: params.secretId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete secret error:", error);
    return NextResponse.json(
      { error: "Failed to delete secret" },
      { status: 500 }
    );
  }
}
```

---

### FR-8: Dashboard Layout with Sidebar (Shadcn Pattern)

**Required Shadcn Components:**

```bash
bunx --bun shadcn@latest add sidebar
bunx --bun shadcn@latest add table
bunx --bun shadcn@latest add avatar
bunx --bun shadcn@latest add badge
bunx --bun shadcn@latest add tabs
bunx --bun shadcn@latest add command # For search
```

**Dashboard Layout File:** `app/(dashboard)/layout.tsx`

```typescript
"use client";

import { AppSidebar } from "@/components/dashboard/app-sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useSession } from "@/lib/auth-client";
import { redirect } from "next/navigation";
import { useEffect } from "react";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session, isPending } = useSession();

  useEffect(() => {
    if (!isPending && !session) {
      redirect("/sign-in");
    }
  }, [session, isPending]);

  if (isPending || !session) {
    return null; // Or loading spinner
  }

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 64)",
          "--header-height": "calc(var(--spacing) * 12)",
        } as React.CSSProperties
      }
    >
      <AppSidebar />
      <SidebarInset>
        <DashboardHeader />
        <div className="flex flex-1 flex-col">
          <div className="@container/main flex flex-1 flex-col gap-2">
            {children}
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
```

---

**App Sidebar Component:** `components/dashboard/app-sidebar.tsx` (NEW)

```typescript
"use client";

import * as React from "react";
import {
  IconFolder,
  IconSettings,
  IconCreditCard,
  IconUsers,
  IconLayoutDashboard,
} from "@tabler/icons-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { OrganizationSwitcher } from "@/components/dashboard/organization-switcher";
import { NavUser } from "@/components/dashboard/nav-user";
import { NavMain } from "@/components/dashboard/nav-main";
import { useSession } from "@/lib/auth-client";
import Link from "next/link";

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { data: session } = useSession();

  const navItems = [
    {
      title: "Dashboard",
      url: "/dashboard",
      icon: IconLayoutDashboard,
    },
    {
      title: "Projects",
      url: "/dashboard/projects",
      icon: IconFolder,
    },
    // Only show Team tab for company users (UI placeholder)
    ...(session?.user?.userType === "company"
      ? [
          {
            title: "Team",
            url: "/dashboard/team",
            icon: IconUsers,
            disabled: true, // Placeholder for Day 8-10
          },
        ]
      : []),
  ];

  const secondaryNav = [
    {
      title: "Settings",
      url: "/dashboard/settings",
      icon: IconSettings,
    },
    {
      title: "Billing",
      url: "/dashboard/billing",
      icon: IconCreditCard,
    },
  ];

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <OrganizationSwitcher />
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navItems} />
        <NavMain items={secondaryNav} className="mt-auto" />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
```

---

**Organization Switcher:** `components/dashboard/organization-switcher.tsx` (NEW)

```typescript
"use client";

import * as React from "react";
import {
  IconChevronDown,
  IconPlus,
  IconBuildingSkyscraper,
} from "@tabler/icons-react";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CreateOrganizationModal } from "@/components/organizations/create-organization-modal";

export function OrganizationSwitcher() {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [currentOrgId, setCurrentOrgId] = useState<string | null>(null);

  // Fetch user's organizations
  const { data: organizations, isLoading } = useQuery({
    queryKey: ["organizations"],
    queryFn: async () => {
      const res = await fetch("/api/organizations");
      if (!res.ok) throw new Error("Failed to fetch organizations");
      return res.json();
    },
  });

  const currentOrg =
    organizations?.find((org: any) => org.id === currentOrgId) ||
    organizations?.[0];

  if (isLoading) {
    return <div className="p-2">Loading...</div>;
  }

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton className="w-full">
                <IconBuildingSkyscraper className="size-5" />
                <span className="truncate font-semibold">
                  {currentOrg?.name || "Select Organization"}
                </span>
                <IconChevronDown className="ml-auto size-4" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              {organizations?.map((org: any) => (
                <DropdownMenuItem
                  key={org.id}
                  onClick={() => setCurrentOrgId(org.id)}
                  className="cursor-pointer"
                >
                  <IconBuildingSkyscraper className="mr-2 size-4" />
                  {org.name}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setShowCreateModal(true)}
                className="cursor-pointer"
              >
                <IconPlus className="mr-2 size-4" />
                Create Organization
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <CreateOrganizationModal
        open={showCreateModal}
        onOpenChange={setShowCreateModal}
      />
    </>
  );
}
```

---

### FR-9: Secrets Table Component (Shadcn DataTable Pattern)

**Reference:** Use the shadcn DataTable pattern shared by user (components/data-table.tsx)

**Secrets Table:** `components/secrets/secrets-table.tsx` (NEW)

```typescript
"use client";

import * as React from "react";
import {
  IconEye,
  IconEyeOff,
  IconCopy,
  IconDotsVertical,
  IconTrash,
  IconEdit,
  IconHistory,
} from "@tabler/icons-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { decryptSecret } from "@/lib/secrets/crypto";
import { formatDistanceToNow } from "date-fns";

interface Secret {
  id: string;
  key: string;
  environmentId: string;
  environment: {
    name: string;
    color: string;
  };
  updatedAt: string;
}

interface SecretsTableProps {
  secrets: Secret[];
  projectVaultKey: string;
  metadata: {
    orgId: string;
    projectId: string;
  };
  onEdit: (secret: Secret) => void;
  onDelete: (secretId: string) => void;
  onViewHistory: (secretId: string) => void;
}

export function SecretsTable({
  secrets,
  projectVaultKey,
  metadata,
  onEdit,
  onDelete,
  onViewHistory,
}: SecretsTableProps) {
  const [search, setSearch] = React.useState("");
  const [revealedSecrets, setRevealedSecrets] = React.useState<
    Record<string, string>
  >({});
  const [loadingSecrets, setLoadingSecrets] = React.useState<Set<string>>(
    new Set()
  );

  // Filter secrets by search
  const filteredSecrets = secrets.filter((secret) =>
    secret.key.toLowerCase().includes(search.toLowerCase())
  );

  const toggleReveal = async (secret: Secret) => {
    if (revealedSecrets[secret.id]) {
      // Hide secret
      setRevealedSecrets((prev) => {
        const newState = { ...prev };
        delete newState[secret.id];
        return newState;
      });
    } else {
      // Reveal secret
      setLoadingSecrets((prev) => new Set(prev).add(secret.id));

      try {
        // Fetch encrypted secret
        const res = await fetch(`/api/secrets/${secret.id}`);
        if (!res.ok) throw new Error("Failed to fetch secret");

        const data = await res.json();

        // Decrypt client-side
        const decryptedValue = await decryptSecret(
          data.encryptedValue,
          data.encryptedValueIV,
          projectVaultKey,
          {
            ...metadata,
            envId: secret.environmentId,
            secretId: secret.id,
          }
        );

        setRevealedSecrets((prev) => ({
          ...prev,
          [secret.id]: decryptedValue,
        }));
      } catch (error) {
        toast.error("Failed to decrypt secret");
        console.error(error);
      } finally {
        setLoadingSecrets((prev) => {
          const newSet = new Set(prev);
          newSet.delete(secret.id);
          return newSet;
        });
      }
    }
  };

  const copySecret = async (secret: Secret) => {
    try {
      // Fetch and decrypt
      const res = await fetch(`/api/secrets/${secret.id}`);
      if (!res.ok) throw new Error("Failed to fetch secret");

      const data = await res.json();
      const decryptedValue = await decryptSecret(
        data.encryptedValue,
        data.encryptedValueIV,
        projectVaultKey,
        {
          ...metadata,
          envId: secret.environmentId,
          secretId: secret.id,
        }
      );

      // Copy to clipboard
      await navigator.clipboard.writeText(decryptedValue);
      toast.success(`${secret.key} copied to clipboard`);

      // Clear clipboard after 60 seconds (security)
      setTimeout(() => {
        navigator.clipboard.writeText("");
      }, 60000);
    } catch (error) {
      toast.error("Failed to copy secret");
      console.error(error);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Search */}
      <div className="flex items-center gap-2">
        <Input
          placeholder="Search secrets..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
        <span className="text-sm text-muted-foreground">
          {filteredSecrets.length} secret(s)
        </span>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Environment</TableHead>
              <TableHead>Value</TableHead>
              <TableHead>Updated</TableHead>
              <TableHead className="w-20">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredSecrets.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="text-center text-muted-foreground"
                >
                  No secrets found
                </TableCell>
              </TableRow>
            ) : (
              filteredSecrets.map((secret) => (
                <TableRow key={secret.id}>
                  <TableCell className="font-mono font-medium">
                    {secret.key}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      style={{ borderColor: secret.environment.color }}
                    >
                      {secret.environment.name}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono">
                    <div className="flex items-center gap-2">
                      <span className="truncate max-w-xs">
                        {revealedSecrets[secret.id] || "***********"}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        onClick={() => toggleReveal(secret)}
                        disabled={loadingSecrets.has(secret.id)}
                      >
                        {revealedSecrets[secret.id] ? (
                          <IconEyeOff className="size-4" />
                        ) : (
                          <IconEye className="size-4" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        onClick={() => copySecret(secret)}
                      >
                        <IconCopy className="size-4" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {formatDistanceToNow(new Date(secret.updatedAt), {
                      addSuffix: true,
                    })}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8">
                          <IconDotsVertical className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => onEdit(secret)}>
                          <IconEdit className="mr-2 size-4" />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => onViewHistory(secret.id)}
                        >
                          <IconHistory className="mr-2 size-4" />
                          View History
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => onDelete(secret.id)}
                        >
                          <IconTrash className="mr-2 size-4" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
```

---

### FR-10: .env Import Modal with Preview

**Component:** `components/secrets/import-env-modal.tsx` (NEW)

```typescript
"use client";

import * as React from "react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { IconX, IconAlertCircle } from "@tabler/icons-react";
import { parseEnvFile, type ParsedSecret } from "@/lib/secrets/env-parser";
import { toast } from "sonner";
import { encryptSecret } from "@/lib/secrets/crypto";
import { cuid } from "@paralleldrive/cuid2";

const importSchema = z.object({
  envContent: z.string().min(1, "Paste your .env file contents"),
  environmentId: z.string().cuid("Select an environment"),
});

interface ImportEnvModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  projectVaultKey: string;
  environments: Array<{ id: string; name: string; color: string }>;
  metadata: {
    orgId: string;
    projectId: string;
  };
  onSuccess: () => void;
}

export function ImportEnvModal({
  open,
  onOpenChange,
  projectId,
  projectVaultKey,
  environments,
  metadata,
  onSuccess,
}: ImportEnvModalProps) {
  const [step, setStep] = useState<"paste" | "preview">("paste");
  const [parsedSecrets, setParsedSecrets] = useState<ParsedSecret[]>([]);
  const [selectedEnvId, setSelectedEnvId] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const form = useForm<z.infer<typeof importSchema>>({
    resolver: zodResolver(importSchema),
  });

  const handleParse = () => {
    const content = form.getValues("envContent");
    const envId = form.getValues("environmentId");

    if (!content || !envId) {
      toast.error("Please fill all fields");
      return;
    }

    const parsed = parseEnvFile(content);

    if (parsed.length === 0) {
      toast.error("No valid secrets found in .env file");
      return;
    }

    setParsedSecrets(parsed);
    setSelectedEnvId(envId);
    setStep("preview");
  };

  const handleRemove = (index: number) => {
    setParsedSecrets((prev) => prev.filter((_, i) => i !== index));
  };

  const handleKeyChange = (index: number, newKey: string) => {
    setParsedSecrets((prev) =>
      prev.map((secret, i) =>
        i === index ? { ...secret, key: newKey.toUpperCase() } : secret
      )
    );
  };

  const handleValueChange = (index: number, newValue: string) => {
    setParsedSecrets((prev) =>
      prev.map((secret, i) =>
        i === index ? { ...secret, value: newValue } : secret
      )
    );
  };

  const handleImport = async () => {
    const validSecrets = parsedSecrets.filter((s) => s.isValid);

    if (validSecrets.length === 0) {
      toast.error("No valid secrets to import");
      return;
    }

    setLoading(true);

    try {
      // Encrypt all secrets client-side
      const encryptedSecrets = await Promise.all(
        validSecrets.map(async (secret) => {
          // Generate secretId client-side to use in AAD binding
          const secretId = cuid();

          const { encryptedValue, encryptedValueIV } = await encryptSecret(
            secret.value,
            projectVaultKey,
            {
              ...metadata,
              envId: selectedEnvId,
              secretId,
            }
          );

          return {
            id: secretId, // Include client-generated ID
            key: secret.key,
            encryptedValue,
            encryptedValueIV,
          };
        })
      );

      // Send to server
      const res = await fetch("/api/secrets/bulk-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          environmentId: selectedEnvId,
          secrets: encryptedSecrets,
        }),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Import failed");
      }

      const result = await res.json();
      toast.success(`Imported ${result.imported} secret(s)`);

      if (result.skipped > 0) {
        toast.info(`Skipped ${result.skipped} duplicate(s)`);
      }

      onSuccess();
      onOpenChange(false);
      resetModal();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Import failed");
    } finally {
      setLoading(false);
    }
  };

  const resetModal = () => {
    setStep("paste");
    setParsedSecrets([]);
    setSelectedEnvId("");
    form.reset();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        onOpenChange(isOpen);
        if (!isOpen) resetModal();
      }}
    >
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {step === "paste" ? "Import .env File" : "Preview & Confirm"}
          </DialogTitle>
          <DialogDescription>
            {step === "paste"
              ? "Paste your .env file contents below. Comments and empty lines will be ignored."
              : `Review ${parsedSecrets.length} secret(s) before importing`}
          </DialogDescription>
        </DialogHeader>

        {step === "paste" ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="environment">Environment</Label>
              <Select
                onValueChange={(value) => form.setValue("environmentId", value)}
              >
                <SelectTrigger id="environment">
                  <SelectValue placeholder="Select environment" />
                </SelectTrigger>
                <SelectContent>
                  {environments.map((env) => (
                    <SelectItem key={env.id} value={env.id}>
                      <div className="flex items-center gap-2">
                        <div
                          className="size-3 rounded-full"
                          style={{ backgroundColor: env.color }}
                        />
                        {env.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="envContent">.env Contents</Label>
              <Textarea
                id="envContent"
                placeholder={`DATABASE_URL=postgresql://...\nSTRIPE_API_KEY=sk_test_...\nAWS_ACCESS_KEY_ID=AKIA...`}
                className="font-mono text-sm h-64"
                {...form.register("envContent")}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader className="bg-muted">
                  <TableRow>
                    <TableHead className="w-12"></TableHead>
                    <TableHead>Key</TableHead>
                    <TableHead>Value Preview</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parsedSecrets.map((secret, index) => (
                    <TableRow key={index}>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          onClick={() => handleRemove(index)}
                        >
                          <IconX className="size-4" />
                        </Button>
                      </TableCell>
                      <TableCell>
                        <Input
                          value={secret.key}
                          onChange={(e) =>
                            handleKeyChange(index, e.target.value)
                          }
                          className="font-mono text-sm"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          value={secret.value}
                          onChange={(e) =>
                            handleValueChange(index, e.target.value)
                          }
                          className="font-mono text-sm"
                        />
                      </TableCell>
                      <TableCell>
                        {secret.isValid ? (
                          <Badge variant="outline" className="bg-green-50">
                            Valid
                          </Badge>
                        ) : (
                          <div className="flex items-center gap-2">
                            <IconAlertCircle className="size-4 text-destructive" />
                            <span className="text-sm text-destructive">
                              {secret.error}
                            </span>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        <DialogFooter>
          {step === "paste" ? (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={handleParse}>Preview Secrets</Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setStep("paste")}>
                Back
              </Button>
              <Button onClick={handleImport} disabled={loading}>
                {loading
                  ? "Importing..."
                  : `Import ${
                      parsedSecrets.filter((s) => s.isValid).length
                    } Secrets`}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

---

## Non-Goals (Out of Scope for Day 5-7)

1. ❌ **Team Collaboration:** Inviting members, key sharing (Day 8-10)
2. ❌ **Audit Logging:** Tracking secret access, exports (deferred)
3. ❌ **Rate Limiting:** API rate limits (not needed for MVP)
4. ❌ **Secret Expiry:** Auto-delete/notify for expiring secrets (future)
5. ❌ **Secret Tags:** Categorization/filtering by tags (future)
6. ❌ **Secret Comments/Notes:** Descriptions or notes on secrets (future)
7. ❌ **Secret Export:** Download secrets as .env or JSON (future)
8. ❌ **CLI Tool:** Command-line interface for secrets (Phase 2)
9. ❌ **API Access:** Personal access tokens for programmatic access (Phase 2)
10. ❌ **Webhooks:** Notify external services on secret changes (future)

---

## Design Considerations

### UI/UX Guidelines

**Dashboard Layout:**

- Sidebar: Fixed 256px width (collapsible on mobile)
- Header: 48px height, sticky
- Content area: Responsive padding (p-4 mobile, p-6 desktop)
- Org switcher in sidebar header

**Color Scheme (Environment Badges):**

- Development: `#3b82f6` (blue-500)
- Staging: `#eab308` (yellow-500)
- Production: `#ef4444` (red-500)
- Custom: User-selected via color picker

**Secret Table:**

- Columns: Name (font-mono, font-medium), Environment (Badge), Value (masked + icons), Updated (relative time), Actions (3-dot menu)
- Row hover: bg-muted/50
- Responsive: Stack on mobile (table → cards)

**Empty States:**

- Show large icon + message + CTA button
- Example: "No secrets yet. Add your first secret or import from .env file"

**Modals:**

- Max width: 2xl (672px)
- Use shadcn Dialog component
- Prevent closing on outside click for forms (use `onPointerDownOutside={(e) => e.preventDefault()}`)

---

## Technical Considerations

### State Management with TanStack Query

**Installation:**

```bash
bun add @tanstack/react-query
```

**Setup Query Client:** `app/(dashboard)/layout.tsx`

```typescript
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      cacheTime: 1000 * 60 * 30, // 30 minutes
    },
  },
});

// Wrap dashboard layout with QueryClientProvider
```

**Query Patterns:**

```typescript
// Fetch organizations
const {
  data: organizations,
  isLoading,
  refetch,
} = useQuery({
  queryKey: ["organizations"],
  queryFn: async () => {
    const res = await fetch("/api/organizations");
    if (!res.ok) throw new Error("Failed to fetch");
    return res.json();
  },
});

// Fetch project secrets
const { data: secrets } = useQuery({
  queryKey: ["secrets", projectId],
  queryFn: async () => {
    const res = await fetch(`/api/projects/${projectId}/secrets`);
    if (!res.ok) throw new Error("Failed to fetch");
    return res.json();
  },
  enabled: !!projectId, // Only fetch when projectId exists
});
```

**Mutation Patterns:**

```typescript
import { useMutation, useQueryClient } from '@tanstack/react-query';

const queryClient = useQueryClient();

const createSecretMutation = useMutation({
  mutationFn: async (data) => {
    const res = await fetch('/api/secrets/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed');
    return res.json();
  },
  onSuccess: () => {
    // Invalidate and refetch secrets
    queryClient.invalidateQueries({ queryKey: ['secrets', projectId] });
    toast.success('Secret created');
  },
  onError: (error) => {
    toast.error(error.message);
  },
});

// Usage
createSecretMutation.mutate({ key: 'API_KEY', value: 'secret', ... });
```

---

### Form Management with React Hook Form + Zod

**Installation:**

```bash
bun add react-hook-form @hookform/resolvers/zod
```

**Create Secret Form Example:**

```typescript
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

const createSecretSchema = z.object({
  key: z.string().regex(/^[A-Z][A-Z0-9_]{0,49}$/, "Invalid key format"),
  value: z.string().min(1, "Value is required").max(10240, "Max 10KB"),
  environmentId: z.string().cuid("Select an environment"),
});

type CreateSecretForm = z.infer<typeof createSecretSchema>;

const form = useForm<CreateSecretForm>({
  resolver: zodResolver(createSecretSchema),
  defaultValues: {
    key: "",
    value: "",
    environmentId: "",
  },
});

// In JSX
<form onSubmit={form.handleSubmit(onSubmit)}>
  <Input
    {...form.register("key")}
    placeholder="SECRET_NAME"
    className="uppercase"
  />
  {form.formState.errors.key && (
    <p className="text-sm text-destructive">
      {form.formState.errors.key.message}
    </p>
  )}
</form>;
```

---

### Security Checklist

**Before Shipping Day 5-7:**

- [ ] Open DevTools Network tab during secret creation
- [ ] Verify secret value NEVER appears in request payload (only encryptedValue)
- [ ] Verify project vault key NEVER appears in request (only wrappedProjectVaultKey)
- [ ] Test AAD binding: Manually change orgId in metadata, decrypt should fail
- [ ] Test IV uniqueness: Create 100 secrets, verify all IVs are unique
- [ ] Test soft delete: Archive project, verify secrets not deleted immediately
- [ ] Test clipboard clear: Copy secret, wait 60 seconds, verify clipboard empty

**Common Vulnerabilities to Avoid:**

1. **IV Reuse:** NEVER reuse IV for different secrets (generate with `crypto.getRandomValues()` per encryption)
2. **AAD Skipping:** ALWAYS include AAD in encrypt/decrypt
3. **Vault Key Leakage:** NEVER log vault keys to console (even in dev mode)
4. **Timing Attacks:** Use constant-time comparison for sensitive operations (Web Crypto API handles this)
5. **XSS in Secret Values:** Always use `textContent`, never `innerHTML` for displaying secrets

---

## Success Metrics (will be done by admin manually)

### Day 5-7 Completion Criteria

**Functional:**

- [ ] User has default organization auto-created after onboarding
- [ ] User can create additional organizations
- [ ] User can switch between organizations
- [ ] User can create projects with custom environments
- [ ] User can add secrets (encrypted client-side with project vault key)
- [ ] User can import secrets from .env file
- [ ] User can reveal secret value (decrypt client-side)
- [ ] User can copy secret without revealing (1-click)
- [ ] User can edit secret
- [ ] User can delete secret
- [ ] User can search/filter secrets by name
- [ ] User can archive projects (soft delete)
- [ ] Company users see "Team" tab placeholder (disabled)

**Technical:**

- [ ] Prisma migration runs successfully (6 new models)
- [ ] Organization vault key generated and wrapped client-side
- [ ] Project vault key generated and wrapped client-side
- [ ] Secrets encrypted with project vault key + AAD binding
- [ ] Network tab shows NO plaintext secrets
- [ ] .env parser correctly ignores comments and empty lines
- [ ] TanStack Query caching works (no duplicate fetches)
- [ ] React Hook Form + Zod validation works
- [ ] No TypeScript errors
- [ ] No console errors in browser

**Quality:**

- [ ] Responsive UI (mobile, tablet, desktop)
- [ ] Empty states shown (no orgs, no projects, no secrets)
- [ ] Loading states on all async operations
- [ ] Error handling for all API failures
- [ ] Success/error toasts for all mutations
- [ ] Lighthouse Accessibility score > 90

---

## Implementation Checklist

### Phase 1: Database & Types (Estimated: 2-3 hours)

- [ ] Update `prisma/schema.prisma` with Organization, OrganizationMember, UserVaultKey, Project, Environment, Secret models
- [ ] Create migration: `bunx prisma migrate dev --name add_organizations_projects_secrets`
- [ ] Generate Prisma client: `bunx prisma generate`
- [ ] Verify schema in Prisma Studio: `bunx prisma studio`
- [ ] Update User model with new relations

---

### Phase 2: Crypto Layer (Estimated: 4-5 hours)

- [ ] Create `lib/organizations/crypto.ts` (generateOrgVaultKey, unwrapOrgVaultKey)
- [ ] Create `lib/projects/crypto.ts` (generateProjectVaultKey, unwrapProjectVaultKey)
- [ ] Create `lib/secrets/crypto.ts` (encryptSecret, decryptSecret with AAD)
- [ ] Create `lib/secrets/env-parser.ts` (parseEnvFile, validateSecretKey, validateSecretValue)
- [ ] Test crypto functions in browser console
- [ ] Verify AAD binding works (tampering detection)
- [ ] Verify IV uniqueness (create 100 secrets, check IVs)

---

### Phase 3: API Routes (Estimated: 5-6 hours)

- [ ] Create `app/api/organizations/create-default/route.ts` (POST)
- [ ] Create `app/api/organizations/route.ts` (GET - list orgs)
- [ ] Create `app/api/organizations/[orgId]/route.ts` (GET, PUT, DELETE)
- [ ] Create `app/api/projects/create/route.ts` (POST)
- [ ] Create `app/api/projects/[projectId]/route.ts` (GET, PUT, DELETE)
- [ ] Create `app/api/projects/[projectId]/archive/route.ts` (POST)
- [ ] Create `app/api/projects/[projectId]/secrets/route.ts` (GET - list secrets)
- [ ] Create `app/api/secrets/create/route.ts` (POST)
- [ ] Create `app/api/secrets/bulk-import/route.ts` (POST)
- [ ] Create `app/api/secrets/[secretId]/route.ts` (GET, PUT, DELETE)
- [ ] Test all endpoints with Thunder Client or Postman

---

### Phase 4: State Management (Estimated: 2 hours)

- [ ] Install TanStack Query: `bun add @tanstack/react-query`
- [ ] Install React Hook Form + Zod: `bun add react-hook-form @hookform/resolvers/zod`
- [ ] Create QueryClient provider in dashboard layout
- [ ] Create query hooks for organizations, projects, secrets
- [ ] Create mutation hooks for create/update/delete operations

---

### Phase 5: Dashboard Layout (Estimated: 4-5 hours)

- [ ] Install shadcn components:
  ```bash
  bunx --bun shadcn@latest add sidebar
  bunx --bun shadcn@latest add table
  bunx --bun shadcn@latest add avatar
  bunx --bun shadcn@latest add badge
  bunx --bun shadcn@latest add tabs
  bunx --bun shadcn@latest add command
  ```
- [ ] Create `components/dashboard/app-sidebar.tsx` (sidebar with org switcher)
- [ ] Create `components/dashboard/organization-switcher.tsx` (dropdown)
- [ ] Create `components/dashboard/nav-main.tsx` (nav items)
- [ ] Create `components/dashboard/nav-user.tsx` (user dropdown with sign out)
- [ ] Create `components/dashboard/dashboard-header.tsx` (top header)
- [ ] Update `app/(dashboard)/layout.tsx` with SidebarProvider
- [ ] Test sidebar collapse, org switcher, navigation

---

### Phase 6: Organization Management (Estimated: 3-4 hours)

- [ ] Create `components/organizations/create-organization-modal.tsx`
- [ ] Implement org vault key generation in modal (client-side)
- [ ] Hook up API call to create organization
- [ ] Add org to QueryClient cache on success
- [ ] Test creating multiple organizations
- [ ] Test switching between organizations

---

### Phase 7: Project Management (Estimated: 4-5 hours)

- [ ] Create `components/projects/create-project-modal.tsx`
- [ ] Add environment selection (checkboxes + custom input with color picker)
- [ ] Implement project vault key generation (client-side)
- [ ] Hook up API call to create project
- [ ] Create `components/projects/project-card.tsx` (display project)
- [ ] Create `app/(dashboard)/dashboard/projects/page.tsx` (project list)
- [ ] Create `app/(dashboard)/dashboard/projects/[projectId]/page.tsx` (secret list)
- [ ] Test creating projects with different environment combinations

---

### Phase 8: Secret Management UI (Estimated: 6-7 hours)

- [ ] Create `components/secrets/secrets-table.tsx` (table with reveal/copy/edit/delete)
- [ ] Implement reveal secret (fetch + decrypt client-side)
- [ ] Implement copy secret (fetch + decrypt + copy, no reveal)
- [ ] Implement search/filter (client-side)
- [ ] Create `components/secrets/create-secret-modal.tsx` (form with RHF + Zod)
- [ ] Implement secret encryption in modal before API call
- [ ] Create `components/secrets/edit-secret-modal.tsx` (update secret)
- [ ] Create `components/secrets/delete-secret-dialog.tsx` (confirmation)
- [ ] Test all CRUD operations

---

### Phase 9: .env Import (Estimated: 3-4 hours)

- [ ] Create `components/secrets/import-env-modal.tsx`
- [ ] Implement paste textarea
- [ ] Implement parser with preview table
- [ ] Allow editing keys/values in preview
- [ ] Allow removing rows
- [ ] Implement bulk encryption before upload
- [ ] Test with various .env formats (comments, quotes, spaces)

---

### Phase 10: Empty States & Polish (Estimated: 3-4 hours)

- [ ] Create empty state for no organizations
- [ ] Create empty state for no projects
- [ ] Create empty state for no secrets
- [ ] Add loading skeletons for all lists
- [ ] Add error boundaries for API failures
- [ ] Polish responsive design (mobile/tablet/desktop)
- [ ] Test dark mode consistency
- [ ] Verify all toasts are user-friendly

---

### Phase 11: Integration with Onboarding (Estimated: 2-3 hours)

- [ ] Update onboarding completion route to call `POST /api/organizations/create-default`
- [ ] Pass wrapped org vault key from client
- [ ] Auto-create "My First Project" after org creation
- [ ] Redirect to dashboard showing new org + project
- [ ] Test full flow: sign up → onboarding → dashboard → add first secret

---

### Phase 12: Testing & Security Audit (Estimated: 4-5 hours)

- [ ] Test complete flow 10 times (sign up → org → project → secrets)
- [ ] Test .env import with 50+ secrets
- [ ] Test revealing 20 secrets simultaneously
- [ ] Test secret updates (update secret multiple times)
- [ ] Test project archiving and restore
- [ ] Open DevTools Network tab, verify NO plaintext secrets ever sent
- [ ] Test AAD tampering (manually change orgId, verify decrypt fails)
- [ ] Test IV uniqueness (create 100 secrets, verify all IVs unique)
- [ ] Test clipboard security (verify clear after 60 seconds)
- [ ] Run Lighthouse audit (aim for 90+ accessibility score)

---

### Phase 13: Documentation (Estimated: 1-2 hours)

- [ ] Update README with new features
- [ ] Document .env import format
- [ ] Add screenshots to `/images/demo-env.png`
- [ ] Document secret key naming conventions
- [ ] Add troubleshooting guide for crypto errors

---

## Appendix

### Useful Commands Reference

```bash
# Database
bunx prisma migrate dev --name add_organizations_projects_secrets
bunx prisma generate
bunx prisma studio

# Dependencies
bun add @tanstack/react-query
bun add react-hook-form @hookform/resolvers/zod
bun add date-fns # For formatDistanceToNow

# shadcn
bunx --bun shadcn@latest add sidebar
bunx --bun shadcn@latest add table
bunx --bun shadcn@latest add avatar
bunx --bun shadcn@latest add badge
bunx --bun shadcn@latest add tabs
bunx --bun shadcn@latest add command

# Development
bun dev                # Start dev server
bun run build          # Build for production
bun start              # Start production server
```

---

### Environment Badge Color Reference

```typescript
export const ENV_COLORS = {
  development: "#3b82f6", // blue-500
  staging: "#eab308", // yellow-500
  production: "#ef4444", // red-500
} as const;
```

---

### Example .env File Format

```env
# Database Configuration
DATABASE_URL=postgresql://user:password@localhost:5432/mydb
DATABASE_POOL_SIZE=10

# API Keys
STRIPE_API_KEY=sk_test_1234567890abcdefghijklmnopqrstuvwxyz
STRIPE_WEBHOOK_SECRET=whsec_abcdefghijklmnopqrstuvwxyz

# AWS Credentials
AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE
AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
AWS_REGION=us-east-1

# OAuth
GOOGLE_CLIENT_ID=123456789-abcdefghijklmnopqrstuvwxyz.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-AbCdEfGhIjKlMnOpQrStUvWxYz

# Feature Flags
ENABLE_ANALYTICS=true
ENABLE_BETA_FEATURES=false

# Empty lines and comments are ignored by parser
```

---

### AAD Binding Examples

**Organization Vault Key:**

```
AAD: user:${userId}:orgVaultKey
```

**Project Vault Key:**

```
AAD: org:${orgId}:project:${projectId}:projectVaultKey
```

**Secret:**

```
AAD: org:${orgId}:project:${projectId}:env:${envId}:secret:${secretId}
```

**Why This Structure?**

- Each level adds context specificity
- Prevents moving ciphertext between contexts
- Detects tampering if metadata changes
- Binds encrypted data to exact organizational hierarchy

---

### Secret Key Validation Regex

```typescript
// Must start with letter, only A-Z0-9_, max 50 chars
const SECRET_KEY_REGEX = /^[A-Z][A-Z0-9_]{0,49}$/;

// Examples:
("API_KEY"); // ✅ Valid
("STRIPE_SECRET_123"); // ✅ Valid
("DATABASE_URL"); // ✅ Valid
("_PRIVATE"); // ❌ Invalid (must start with letter)
("my-secret"); // ❌ Invalid (no hyphens)
("lowercase"); // ❌ Invalid (must be uppercase)
"A" + "B".repeat(50); // ❌ Invalid (too long)
```

---

### Image Reference

**File:** `images/demo-env.png` (to be added)

**Description:** Screenshot showing:

- Sidebar with org switcher
- Projects list
- Secret table with columns: Name, Environment (badge), Value (masked + eye icon), Updated, Actions (3-dot menu)
- "Add Secret" and "Import .env" buttons
- Search bar with secret count

---

**End of PRD**

This document is the comprehensive source of truth for Day 5-7 implementation. It covers:

- ✅ Complete database schema (6 new models)
- ✅ 3-layer crypto hierarchy (personal → org → project vault keys)
- ✅ 16 API routes with idempotency and security
- ✅ Modern dashboard UI with shadcn patterns
- ✅ .env import with smart parsing
- ✅ Project soft-delete
- ✅ Client-side encryption/decryption
- ✅ TanStack Query + React Hook Form + Zod
- ✅ Security best practices and audit checklist

**Implementation Time:** 3-4 days for a mid-level developer
**Code Quality:** Production-ready with comprehensive error handling
**Security:** Zero-knowledge architecture with AAD binding

A junior developer should be able to implement this feature end-to-end using only this PRD. 🚀
