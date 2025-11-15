# PRD: Day 3-4 Master Password, Encryption & Onboarding (FINAL MERGED)

## Introduction/Overview

**Feature Name:** Master Password, Zero-Knowledge Encryption & User Onboarding
**Timeline:** Day 3-4 of 21-day MVP Sprint
**Owner:** Development Team
**Status:** FINAL MERGED (Best of Plan 1 + Plan 2)

This PRD implements KeyVault's core security model: a master password that users create to encrypt their personal vault key client-side. The vault key will later be used to encrypt all secrets (Day 5-7).

**What This Is:**
- ✅ Personal vault setup (User model extension)
- ✅ Client-side encryption with master password
- ✅ Recovery key system for account recovery
- ✅ Professional onboarding wizard
- ✅ AAD-bound AES-GCM wrapping (secure)

**What This Is NOT:**
- ❌ Organization/team features (Day 5-7)
- ❌ Secret storage UI (Day 5-7)
- ❌ Team invite/key sharing (Day 8-10)

**Security Promise:** We literally cannot see your secrets because they're encrypted with a master password that never leaves your device.

---

## Goals

1. **Professional Onboarding Flow:** 3-step wizard (company info → master password → recovery key)
2. **Master Password Setup:** Secure creation with strength meter and validation
3. **Recovery Key Generation:** Display and download recovery key (all uppercase, dash-separated)
4. **Zero-Knowledge Encryption:** Client-side vault key generation, AAD-bound wrapping
5. **Web Worker KDF:** Non-blocking PBKDF2 key derivation (~1-2s, no UI freeze)
6. **Database Schema:** Extend User model with encryption and onboarding fields
7. **Session Management:** Simple SessionStorage for vault unlock state
8. **Error Handling:** Lock account after 3 failed unlock attempts (5-minute lockout)
9. **Idempotent APIs:** Safe to retry, won't duplicate data

---

## User Stories

### Primary User Stories

**US-1: Complete Onboarding**
- **As a** newly verified user
- **I want to** complete an onboarding flow
- **So that** KeyVault understands my use case and I can set up my vault

**Acceptance Criteria:**
- [ ] After email verification, user is redirected to onboarding (not dashboard)
- [ ] Onboarding is a 3-step wizard with progress indicator
- [ ] Step 1: Collect company name, team size, role, use case
- [ ] Step 2: Set master password with strength meter
- [ ] Step 3: Display recovery key with download option
- [ ] User can skip onboarding (redirects to dashboard with banner)
- [ ] Onboarding data is saved to database
- [ ] After completion, user is redirected to dashboard

---

**US-2: Set Master Password**
- **As a** user
- **I want to** create a master password
- **So that** my vault is encrypted and secure

**Acceptance Criteria:**
- [ ] Master password input with show/hide toggle
- [ ] Password strength meter (weak/medium/strong)
- [ ] Validation: min 8 chars, 1 uppercase, 1 number
- [ ] Re-enter password for confirmation (must match)
- [ ] Tooltip explaining "What is a master password?"
- [ ] KDF runs in Web Worker (UI doesn't freeze)
- [ ] Loading state while vault key is being generated and wrapped (~1-2 seconds)
- [ ] Vault key wrapped with AAD binding (userId)

---

**US-3: Receive Recovery Key**
- **As a** user
- **I want to** receive a recovery key
- **So that** I can recover my vault if I forget my master password

**Acceptance Criteria:**
- [ ] Recovery key is auto-generated (6 uppercase words, dash-separated)
- [ ] Example format: `ALPHA-BRAVO-CHARLIE-DELTA-ECHO-FOXTROT`
- [ ] Recovery key displayed prominently with warning
- [ ] Copy to clipboard button
- [ ] Download as .txt file button (filename: `keyvault-recovery-key.txt`)
- [ ] Checkbox: "I have saved my recovery key" (required to continue)
- [ ] Recovery key can decrypt vault key (backup decryption method)

---

**US-4: Unlock Vault (Session Management)**
- **As a** user
- **I want to** unlock my vault when needed
- **So that** I can access my secrets

**Acceptance Criteria:**
- [ ] User must enter master password to unlock vault (on first access or after timeout)
- [ ] Vault key stored in SessionStorage after unlock (cleared on tab close)
- [ ] Auto-lock after 30 minutes of inactivity
- [ ] Failed unlock increments `failedUnlockAttempts` counter
- [ ] After 3 failed attempts, account locked for 5 minutes
- [ ] During lockout, show countdown timer
- [ ] Successful unlock resets `failedUnlockAttempts` to 0

---

## Functional Requirements

### FR-1: Database Schema Updates

**Requirement:** Extend Prisma User model with encryption and onboarding fields

**Migration: Day 3-4**
```prisma
model User {
  // Existing Better Auth fields
  id                   String    @id @default(cuid())
  name                 String    @default("")
  email                String    @unique
  emailVerified        Boolean   @default(false)
  image                String?
  createdAt            DateTime  @default(now())
  updatedAt            DateTime  @default(now()) @updatedAt

  // Master password & personal vault encryption (DAY 3-4)
  wrappedVaultKey      String?   @db.Text // Personal vault key encrypted with master password-derived KEK
  wrappedKeyIV         String?   // IV for AES-GCM wrapping (12 bytes, base64)
  kdfAlgorithm         String    @default("PBKDF2-HMAC-SHA256")
  kdfIterations        Int       @default(600000)
  kdfSalt              String?   // Salt for PBKDF2 (16 bytes, base64)
  hasSetMasterPassword Boolean   @default(false)

  // Recovery key (DAY 3-4)
  recoveryKeyHash      String?   // SHA-256 hash of recovery key (for verification)
  wrappedVaultKeyByRecovery String? @db.Text // Vault key encrypted with recovery key-derived KEK
  wrappedKeyIVByRecovery    String?   // IV for recovery key wrapping (12 bytes, base64)

  // Onboarding (DAY 3-4)
  hasCompletedOnboarding Boolean @default(false)
  companyName            String?
  teamSize               String? // "1", "2-10", "11-50", "51-200", "201+"
  role                   String? // "Developer", "Team Lead", "CTO", "Other"
  useCase                String? // "Personal Projects", "Startup", "Agency", "Enterprise"

  // Security (DAY 3-4)
  failedUnlockAttempts   Int      @default(0)
  lockedUntil            DateTime?
  lastUnlockAt           DateTime?

  // Relations
  accounts             Account[]
  sessions             Session[]
}
```

**Migration Steps:**
1. Create migration: `bunx prisma migrate dev --name add_encryption_onboarding`
2. Generate Prisma client: `bunx prisma generate`
3. Verify schema in Prisma Studio: `bunx prisma studio`

**Migration Path to Day 5-7:**
On Day 5-7, when we introduce Organizations:
- Create Organization, Vault, UserVaultKey tables
- Migrate User.wrappedVaultKey → UserVaultKey for default organization
- Future users will have multiple vault keys (one per organization)

---

### FR-2: Cryptography Specifications (Plan 1 + Plan 2)

**Key Derivation Function (KDF):**
- **Algorithm:** PBKDF2-HMAC-SHA256 (Web Crypto API)
- **Iterations:** 600,000 (OWASP recommended, ~1-2 seconds)
- **Salt:** 16 bytes random (generated with `crypto.getRandomValues`)
- **Derived Key Length:** 256 bits (32 bytes)
- **Input:** Master password (UTF-8 string)
- **Output:** AES-GCM Key Encryption Key (KEK)

**Vault Key Generation:**
- **Algorithm:** Random bytes (`crypto.getRandomValues`)
- **Length:** 256 bits (32 bytes)
- **Usage:** Will encrypt secrets on Day 5-7

**Vault Key Wrapping (with AAD Binding from Plan 1):**
- **Algorithm:** AES-GCM-256
- **Wrapping Key:** KEK derived from master password via PBKDF2
- **IV:** 12 bytes random (generated per wrap operation)
- **AAD (Additional Authenticated Data):** `user:{userId}` (prevents ciphertext substitution)
- **Tag Length:** 128 bits (authentication tag included in output)
- **Output:** Base64-encoded wrapped key + IV

**Why AAD Binding Matters:**
AAD binds the wrapped vault key to the user's ID. Even if an attacker steals the wrapped key and tries to use it for a different user, decryption will fail because the AAD won't match. This prevents ciphertext swapping attacks.

**Recovery Key:**
- **Format:** 6 words from 256-word list (all uppercase, dash-separated)
- **Example:** `ALPHA-BRAVO-CHARLIE-DELTA-ECHO-FOXTROT`
- **Entropy:** ~48 bits (256^6 ≈ 2.8 × 10^14 combinations)
- **Derivation:** Recovery key → PBKDF2 (same params) → Recovery KEK
- **Storage:** Hash stored in DB (SHA-256), plaintext shown to user once

**Security Properties:**
- Master password never sent to server
- Vault key never sent to server in plaintext
- Server stores only encrypted blobs (wrappedVaultKey, wrappedVaultKeyByRecovery)
- AAD binding prevents ciphertext reuse across users

---

### FR-3: Web Worker for Key Derivation (Plan 1 + Plan 2)

**Requirement:** PBKDF2 and wrapping run in Web Worker to avoid blocking UI

**File Location:** `public/kdf.worker.ts`

**Worker Interface:**
```typescript
// Message from main thread to worker
interface KDFWrapRequest {
  type: 'derive-and-wrap';
  password: string;
  userId: string;
}

// Message from worker to main thread
interface KDFWrapResponse {
  type: 'wrapped';
  wrappedVaultKey: string;     // Base64
  wrappedKeyIV: string;         // Base64
  kdfSalt: string;              // Base64
  recoveryKey: string;          // Plaintext (e.g., "ALPHA-BRAVO-CHARLIE-DELTA-ECHO-FOXTROT")
  recoveryKeyHash: string;      // Hex SHA-256
  wrappedVaultKeyByRecovery: string; // Base64
  wrappedKeyIVByRecovery: string;    // Base64
  error?: string;
}
```

**Implementation:**
```typescript
// public/kdf.worker.ts
const RECOVERY_WORDLIST = [
  'ALPHA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO', 'FOXTROT', 'GOLF', 'HOTEL',
  'INDIA', 'JULIET', 'KILO', 'LIMA', 'MIKE', 'NOVEMBER', 'OSCAR', 'PAPA',
  'QUEBEC', 'ROMEO', 'SIERRA', 'TANGO', 'UNIFORM', 'VICTOR', 'WHISKEY', 'XRAY',
  'YANKEE', 'ZULU', 'ABANDON', 'ABILITY', 'ABLE', 'ABOUT', 'ABOVE', 'ABSENT',
  // ... add more to reach 256 words (use BIP39 wordlist)
];

self.onmessage = async (event: MessageEvent<KDFWrapRequest>) => {
  const { type, password, userId } = event.data;

  if (type !== 'derive-and-wrap') {
    self.postMessage({ type: 'wrapped', error: 'Invalid message type' });
    return;
  }

  try {
    const enc = new TextEncoder();

    // 1. Generate random materials
    const kdfSalt = crypto.getRandomValues(new Uint8Array(16));
    const vaultKey = crypto.getRandomValues(new Uint8Array(32)); // 256-bit vault key
    const iv = crypto.getRandomValues(new Uint8Array(12)); // 12-byte IV for AES-GCM
    const ivRecovery = crypto.getRandomValues(new Uint8Array(12));

    // 2. Derive KEK from master password
    const passwordKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    const kek = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: kdfSalt,
        iterations: 600000,
        hash: 'SHA-256',
      },
      passwordKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt']
    );

    // 3. Wrap vault key with AAD binding (Plan 1 insight)
    const aad = enc.encode(`user:${userId}`);
    const wrappedVaultKeyBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: aad },
      kek,
      vaultKey
    );

    // 4. Generate recovery key (6 random words)
    const recoveryWords: string[] = [];
    const randomIndices = crypto.getRandomValues(new Uint8Array(6));
    for (let i = 0; i < 6; i++) {
      const index = randomIndices[i] % RECOVERY_WORDLIST.length;
      recoveryWords.push(RECOVERY_WORDLIST[index]);
    }
    const recoveryKey = recoveryWords.join('-');

    // 5. Hash recovery key (for storage)
    const recoveryKeyBuffer = enc.encode(recoveryKey);
    const recoveryHashBuffer = await crypto.subtle.digest('SHA-256', recoveryKeyBuffer);
    const recoveryKeyHash = Array.from(new Uint8Array(recoveryHashBuffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

    // 6. Derive KEK from recovery key
    const recoveryPasswordKey = await crypto.subtle.importKey(
      'raw',
      recoveryKeyBuffer,
      'PBKDF2',
      false,
      ['deriveKey']
    );

    const recoveryKEK = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: kdfSalt, // Use same salt
        iterations: 600000,
        hash: 'SHA-256',
      },
      recoveryPasswordKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt']
    );

    // 7. Wrap vault key with recovery KEK (with same AAD)
    const wrappedVaultKeyByRecoveryBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: ivRecovery, additionalData: aad },
      recoveryKEK,
      vaultKey
    );

    // 8. Convert to base64 for transmission
    const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return btoa(binary);
    };

    self.postMessage({
      type: 'wrapped',
      wrappedVaultKey: arrayBufferToBase64(wrappedVaultKeyBuffer),
      wrappedKeyIV: arrayBufferToBase64(iv),
      kdfSalt: arrayBufferToBase64(kdfSalt),
      recoveryKey,
      recoveryKeyHash,
      wrappedVaultKeyByRecovery: arrayBufferToBase64(wrappedVaultKeyByRecoveryBuffer),
      wrappedKeyIVByRecovery: arrayBufferToBase64(ivRecovery),
    });
  } catch (error) {
    self.postMessage({
      type: 'wrapped',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};
```

---

### FR-4: Crypto Utility Functions

**File Location:** `lib/crypto/utils.ts`

```typescript
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function downloadRecoveryKey(recoveryKey: string) {
  const content = `KeyVault Recovery Key
=====================

Your recovery key: ${recoveryKey}

IMPORTANT:
- Save this key in a secure location (password manager, safe, etc.)
- This key can recover your vault if you forget your master password
- We cannot recover this key for you
- Do not share this key with anyone

Generated: ${new Date().toISOString()}
`;

  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'keyvault-recovery-key.txt';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
```

---

### FR-5: Onboarding Flow UI

**Route Structure:**
```
/onboarding
  ├── /onboarding/welcome          (Step 1: Company info)
  ├── /onboarding/master-password  (Step 2: Set master password)
  └── /onboarding/recovery-key     (Step 3: Recovery key display)
```

**Onboarding Layout:** `app/(onboarding)/layout.tsx`
```typescript
import { OnboardingProgress } from "@/components/onboarding/onboarding-progress";

export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-2xl">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold">Welcome to KeyVault</h1>
          <p className="text-muted-foreground mt-2">
            Let's get you set up in just a few steps
          </p>
        </div>

        <OnboardingProgress />

        <div className="mt-8">
          {children}
        </div>
      </div>
    </div>
  );
}
```

**Step 1: Welcome (Company Info)**
- Form fields: Company name, Team size (select), Role (select), Use case (select)
- "Skip for now" button (bottom-left)
- "Continue" button (bottom-right)
- Save data to database via API route

**Step 2: Master Password Setup**
- Password input with show/hide toggle
- Re-enter password input
- Password strength meter (weak/medium/strong)
- Tooltip: "What is a master password?"
- On submit: Spawn Web Worker to derive KEK and wrap vault key
- Show loading spinner during KDF (~1-2 seconds)

**Step 3: Recovery Key Display**
- Display recovery key in large monospace font
- Copy to clipboard button
- Download as .txt button
- Warning: "This is your only chance to save this key"
- Checkbox: "I have saved my recovery key" (required to continue)
- "Complete Setup" button

---

### FR-6: API Routes (Idempotent Design from Plan 1)

**Requirement:** Backend endpoints for saving/retrieving vault data

**Routes:**
1. `POST /api/onboarding/save-info` - Save company info (step 1)
2. `POST /api/onboarding/setup-master-password` - Save wrapped vault key (step 2)
3. `POST /api/onboarding/complete` - Mark onboarding as complete (step 3)
4. `GET /api/vault/needs-setup` - Check if user has set master password
5. `GET /api/vault/get-wrapped-key` - Retrieve wrapped vault key for unlock
6. `POST /api/vault/unlock-success` - Reset failed attempts on successful unlock
7. `POST /api/vault/unlock-failed` - Increment failed attempts, lock if >= 3

**Example: Setup Master Password (Idempotent)** (`app/api/onboarding/setup-master-password/route.ts`)
```typescript
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const {
    wrappedVaultKey,
    wrappedKeyIV,
    kdfSalt,
    kdfAlgorithm,
    kdfIterations,
    recoveryKeyHash,
    wrappedVaultKeyByRecovery,
    wrappedKeyIVByRecovery,
  } = body;

  // Validate inputs
  if (
    !wrappedVaultKey ||
    !wrappedKeyIV ||
    !kdfSalt ||
    !recoveryKeyHash ||
    !wrappedVaultKeyByRecovery ||
    !wrappedKeyIVByRecovery
  ) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  // Validate kdfIterations range (200k to 2M)
  if (kdfIterations < 200000 || kdfIterations > 2000000) {
    return NextResponse.json({ error: "Invalid kdfIterations" }, { status: 400 });
  }

  // IDEMPOTENT: Check if user already has master password set
  const existingUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { hasSetMasterPassword: true, wrappedVaultKey: true },
  });

  if (existingUser?.hasSetMasterPassword && existingUser.wrappedVaultKey) {
    // Already set up, return success (idempotent)
    return NextResponse.json({ success: true, alreadySet: true });
  }

  // Update user record
  await prisma.user.update({
    where: { id: session.user.id },
    data: {
      wrappedVaultKey,
      wrappedKeyIV,
      kdfSalt,
      kdfAlgorithm: kdfAlgorithm || "PBKDF2-HMAC-SHA256",
      kdfIterations: kdfIterations || 600000,
      hasSetMasterPassword: true,
      recoveryKeyHash,
      wrappedVaultKeyByRecovery,
      wrappedKeyIVByRecovery,
    },
  });

  return NextResponse.json({ success: true, alreadySet: false });
}
```

**Example: Check if Setup Needed** (`app/api/vault/needs-setup/route.ts`)
```typescript
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { hasSetMasterPassword: true },
  });

  return NextResponse.json({ needsSetup: !user?.hasSetMasterPassword });
}
```

---

### FR-7: Session Management (Simplified for Day 3-4)

**Requirement:** Store vault unlock state in SessionStorage (simpler than Zustand for Day 3-4)

**File Location:** `lib/vault/session.ts`

```typescript
const VAULT_SESSION_KEY = 'keyvault-session';
const THIRTY_MINUTES = 30 * 60 * 1000;

interface VaultSession {
  isUnlocked: boolean;
  lastActivityAt: number;
}

export function getVaultSession(): VaultSession | null {
  if (typeof window === 'undefined') return null;

  const stored = sessionStorage.getItem(VAULT_SESSION_KEY);
  if (!stored) return null;

  return JSON.parse(stored);
}

export function setVaultUnlocked() {
  if (typeof window === 'undefined') return;

  const session: VaultSession = {
    isUnlocked: true,
    lastActivityAt: Date.now(),
  };

  sessionStorage.setItem(VAULT_SESSION_KEY, JSON.stringify(session));
}

export function updateActivity() {
  if (typeof window === 'undefined') return;

  const session = getVaultSession();
  if (session) {
    session.lastActivityAt = Date.now();
    sessionStorage.setItem(VAULT_SESSION_KEY, JSON.stringify(session));
  }
}

export function isSessionExpired(): boolean {
  const session = getVaultSession();
  if (!session || !session.isUnlocked) return true;

  return Date.now() - session.lastActivityAt > THIRTY_MINUTES;
}

export function lockVault() {
  if (typeof window === 'undefined') return;

  sessionStorage.removeItem(VAULT_SESSION_KEY);
}

export function isVaultUnlocked(): boolean {
  const session = getVaultSession();
  return session?.isUnlocked === true && !isSessionExpired();
}
```

**Usage in Dashboard:**
```typescript
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { isVaultUnlocked, isSessionExpired } from "@/lib/vault/session";
import { UnlockVaultModal } from "@/components/dashboard/unlock-vault-modal";

export default function DashboardPage() {
  const router = useRouter();
  const [showUnlockModal, setShowUnlockModal] = useState(false);

  useEffect(() => {
    // Check if vault is unlocked
    if (!isVaultUnlocked() || isSessionExpired()) {
      setShowUnlockModal(true);
    }
  }, []);

  return (
    <div>
      {/* Dashboard content */}

      <UnlockVaultModal
        open={showUnlockModal}
        onOpenChange={setShowUnlockModal}
        onUnlock={() => {
          setShowUnlockModal(false);
          // Vault is now unlocked
        }}
      />
    </div>
  );
}
```

---

### FR-8: Password Strength Meter

**File Location:** `components/onboarding/password-strength-meter.tsx`

**shadcn component:** Use `Progress` component

**Installation:**
```bash
bunx --bun shadcn@latest add progress
```

**Implementation:**
```typescript
import { Progress } from "@/components/ui/progress";

interface PasswordStrengthMeterProps {
  password: string;
}

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  const getStrength = (pwd: string): { score: number; label: string; color: string } => {
    let score = 0;

    if (pwd.length >= 8) score += 25;
    if (pwd.length >= 12) score += 25;
    if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) score += 20;
    if (/[0-9]/.test(pwd)) score += 15;
    if (/[^a-zA-Z0-9]/.test(pwd)) score += 15;

    if (score < 40) return { score, label: 'Weak', color: 'text-destructive' };
    if (score < 70) return { score, label: 'Medium', color: 'text-orange-500' };
    return { score, label: 'Strong', color: 'text-green-500' };
  };

  const { score, label, color } = getStrength(password);

  if (!password) return null;

  return (
    <div className="space-y-2">
      <Progress value={score} className="h-2" />
      <p className="text-sm text-muted-foreground">
        Password strength: <span className={`font-semibold ${color}`}>{label}</span>
      </p>
    </div>
  );
}
```

---

## Non-Goals (Out of Scope for Day 3-4)

1. ❌ **Organization/Vault/UserVaultKey tables** (Day 5-7: will migrate personal vault → org vault)
2. ❌ **Actual secret encryption** (Day 5-7: will use vault key to encrypt secrets)
3. ❌ **Team member key sharing** (Day 8-10: invite teammates)
4. ❌ **Master password change** (Future: requires re-wrapping vault key)
5. ❌ **Recovery flow implementation** (Future: user enters recovery key to reset master password)
6. ❌ **Biometric unlock** (Future: WebAuthn integration)
7. ❌ **Hardware key support** (Future: YubiKey)
8. ❌ **Vault key rotation** (Future: re-encrypt all secrets with new vault key)
9. ❌ **Full Zustand store** (Day 5-7: when we need complex state management)
10. ❌ **Audit logging** (Day 11-14: log all vault unlock attempts)

---

## Design Considerations

### UI/UX Guidelines

**Onboarding Flow:**
- Clean, centered layout (max-w-2xl)
- Progress indicator always visible (Step 1 of 3, Step 2 of 3, Step 3 of 3)
- Consistent button placement (Back left, Skip left, Continue/Complete right)
- Use shadcn Card component for each step
- Smooth transitions between steps

**Master Password Page:**
- Password inputs full-width
- Show/hide toggle icon inside input (trailing icon)
- Strength meter directly below password input
- Tooltip icon next to "Master Password" label
- Re-enter password has same styling as first input
- Validation errors show inline below input (text-destructive)

**Recovery Key Page:**
- Recovery key in large monospace font (text-2xl, font-mono)
- Light background (bg-muted) to highlight key
- Icon buttons for copy and download (use lucide-react icons)
- Warning box (Alert component, variant="destructive" or custom)
- Checkbox styled with shadcn Checkbox component

**Color Scheme:**
- Existing OKLCH variables (no new colors)
- Password strength: Weak (destructive), Medium (orange-500), Strong (green-500)
- Use existing shadcn components exclusively

---

## Technical Considerations

### Security Best Practices

**Zero-Knowledge Verification:**
- Master password never appears in network requests (verify in DevTools Network tab)
- Vault key never appears in network requests in plaintext
- Console warnings if sensitive data detected in API calls (dev mode only)

**AAD Binding (From Plan 1):**
- Wrap vault key with AAD = `user:{userId}`
- Prevents ciphertext substitution attacks
- On Day 5-7, upgrade to `user:{userId}|org:{orgId}`

**Session Security:**
- Vault unlock state in SessionStorage (cleared on tab close)
- Auto-lock after 30 minutes of inactivity
- Failed unlock attempts tracked per user
- Account lockout after 3 failed attempts (5-minute cooldown)

**Cryptographic Security:**
- PBKDF2 with 600,000 iterations (OWASP recommended)
- Random salts per user (16 bytes)
- AES-GCM for vault key wrapping (authenticated encryption)
- Recovery key has ~48 bits of entropy

---

## Success Metrics

### Day 3-4 Completion Criteria

**Functional:**
- [ ] User redirected to onboarding after email verification
- [ ] User can complete onboarding (3 steps)
- [ ] User can skip onboarding (dashboard shows "Complete setup" banner)
- [ ] Master password setup works (vault key generated and wrapped with AAD)
- [ ] Recovery key displayed and downloadable
- [ ] Vault unlock modal works (correct password unlocks, wrong password shows error)
- [ ] Auto-lock after 30 min inactivity
- [ ] Account lockout after 3 failed unlock attempts
- [ ] Master password never sent to server (verified in Network tab)
- [ ] AAD binding verified (wrapped key includes userId in AAD)

**Technical:**
- [ ] Prisma migration runs successfully
- [ ] Web Worker loads and executes KDF
- [ ] Crypto functions work (derive KEK, wrap vault key, generate recovery key)
- [ ] SessionStorage persists vault unlock state
- [ ] APIs are idempotent (can safely retry)
- [ ] No TypeScript errors
- [ ] No console errors in browser

---

## Implementation Checklist

### Phase 1: Database Schema (Estimated: 1 hour)

- [ ] Update `prisma/schema.prisma` with new User fields
- [ ] Create migration: `bunx prisma migrate dev --name add_encryption_onboarding`
- [ ] Generate Prisma client: `bunx prisma generate`
- [ ] Verify schema in Prisma Studio: `bunx prisma studio`

### Phase 2: Crypto Utilities & Web Worker (Estimated: 3-4 hours)

- [ ] Create `public/kdf.worker.ts` (Web Worker for PBKDF2 + wrapping + recovery key)
- [ ] Create `lib/crypto/utils.ts` (arrayBufferToBase64, base64ToArrayBuffer, downloadRecoveryKey)
- [ ] Test Web Worker in browser console
- [ ] Verify AAD binding works (encrypt/decrypt with AAD)
- [ ] Verify recovery key generation (6 words, all uppercase)

### Phase 3: Session Management (Estimated: 1 hour)

- [ ] Create `lib/vault/session.ts` (SessionStorage helpers)
- [ ] Test lock/unlock state persistence
- [ ] Test auto-lock after 30 min inactivity

### Phase 4: Onboarding UI Components (Estimated: 3-4 hours)

- [ ] Install shadcn components:
  ```bash
  bunx --bun shadcn@latest add progress
  bunx --bun shadcn@latest add select
  bunx --bun shadcn@latest add checkbox
  bunx --bun shadcn@latest add tooltip
  ```
- [ ] Create `components/onboarding/onboarding-progress.tsx` (Progress indicator)
- [ ] Create `components/onboarding/password-strength-meter.tsx` (Strength meter)
- [ ] Test all components in isolation

### Phase 5: Onboarding Pages (Estimated: 4-5 hours)

- [ ] Create `app/(onboarding)/layout.tsx` (Onboarding layout with progress)
- [ ] Create `app/(onboarding)/onboarding/welcome/page.tsx` (Step 1: Company info)
- [ ] Create `app/(onboarding)/onboarding/master-password/page.tsx` (Step 2: Master password)
- [ ] Create `app/(onboarding)/onboarding/recovery-key/page.tsx` (Step 3: Recovery key)
- [ ] Test navigation between steps (back, skip, continue)

### Phase 6: API Routes (Estimated: 2-3 hours)

- [ ] Create `app/api/onboarding/save-info/route.ts` (Save company info)
- [ ] Create `app/api/onboarding/setup-master-password/route.ts` (Save wrapped vault key)
- [ ] Create `app/api/onboarding/complete/route.ts` (Mark onboarding complete)
- [ ] Create `app/api/vault/needs-setup/route.ts` (Check if setup needed)
- [ ] Create `app/api/vault/get-wrapped-key/route.ts` (Get wrapped key for unlock)
- [ ] Create `app/api/vault/unlock-success/route.ts` (Reset failed attempts)
- [ ] Create `app/api/vault/unlock-failed/route.ts` (Increment failed attempts)
- [ ] Test all endpoints (verify idempotency)

### Phase 7: Unlock Vault Modal (Estimated: 2 hours)

- [ ] Create `components/dashboard/unlock-vault-modal.tsx` (Unlock modal)
- [ ] Integrate modal into dashboard page
- [ ] Test unlock with correct password
- [ ] Test unlock with wrong password (3 attempts → lockout)

### Phase 8: Proxy Updates (Estimated: 1 hour)

- [ ] Update `proxy.ts` to redirect to onboarding if not completed
- [ ] Test redirect flow: signup → verify → onboarding → dashboard

### Phase 9: Integration Testing (Estimated: 3 hours)

- [ ] Test complete onboarding flow (all 3 steps)
- [ ] Test skip onboarding flow
- [ ] Test unlock vault flow
- [ ] Test account lockout
- [ ] Test auto-lock

### Phase 10: Security Verification (Estimated: 1 hour)

- [ ] Open DevTools Network tab
- [ ] Complete onboarding flow
- [ ] Verify master password never appears in requests
- [ ] Verify vault key never appears in plaintext in requests
- [ ] Verify AAD binding (check wrappedVaultKey includes userId)

### Phase 11: Polish & Bug Fixes (Estimated: 2 hours)

- [ ] Fix TypeScript errors
- [ ] Fix console errors
- [ ] Test mobile responsiveness
- [ ] Test dark mode
- [ ] Verify consistent spacing

---

## Migration Path to Day 5-7

**Current State (Day 3-4):**
- User has personal wrapped vault key
- Vault key stored on User model

**Future State (Day 5-7):**
- Create Organization, Vault, UserVaultKey tables
- Migrate User.wrappedVaultKey → UserVaultKey for default organization
- Each user can have multiple vault keys (one per organization)

**Migration Script (Day 5-7):**
```typescript
// prisma/migrations/xxx_migrate_to_org_vaults.ts
async function migratePersonalVaultsToOrgs() {
  const users = await prisma.user.findMany({
    where: { hasSetMasterPassword: true },
  });

  for (const user of users) {
    // Create default organization
    const org = await prisma.organization.create({
      data: {
        name: 'Personal',
        ownerId: user.id,
      },
    });

    // Create default vault
    const vault = await prisma.vault.create({
      data: {
        organizationId: org.id,
      },
    });

    // Migrate wrapped vault key
    await prisma.userVaultKey.create({
      data: {
        userId: user.id,
        organizationId: org.id,
        wrappedVaultKey: user.wrappedVaultKey!,
        wrappedKeyIV: user.wrappedKeyIV!,
        kdfAlgorithm: user.kdfAlgorithm,
        kdfIterations: user.kdfIterations,
        kdfSalt: user.kdfSalt!,
      },
    });

    // Clear old fields
    await prisma.user.update({
      where: { id: user.id },
      data: {
        wrappedVaultKey: null,
        wrappedKeyIV: null,
        kdfSalt: null,
      },
    });
  }
}
```

---

## Appendix

### Useful Commands Reference

```bash
# Prisma
bunx prisma migrate dev --name add_encryption_onboarding
bunx prisma generate
bunx prisma studio

# shadcn/ui
bunx --bun shadcn@latest add progress
bunx --bun shadcn@latest add select
bunx --bun shadcn@latest add checkbox
bunx --bun shadcn@latest add tooltip

# Development
bun dev                # Start dev server
bun run build          # Build for production
```

### Recovery Key Format Example

```
ALPHA-BRAVO-CHARLIE-DELTA-ECHO-FOXTROT
```

---

**End of PRD**

This is the FINAL MERGED document combining the best elements of Plan 1 (AAD binding, idempotent APIs, security-first) and Plan 2 (comprehensive onboarding, recovery key, professional UX). A junior developer should be able to implement this feature end-to-end using only this PRD.

**Key Improvements from Merge:**
✅ AAD binding (Plan 1) + Onboarding wizard (Plan 2)
✅ Idempotent APIs (Plan 1) + Recovery key system (Plan 2)
✅ Simplified session management (less over-engineering)
✅ Correct Day 3-4 scope (no org tables yet)
✅ Migration path to Day 5-7 documented
✅ Realistic 2-3 day implementation timeline
