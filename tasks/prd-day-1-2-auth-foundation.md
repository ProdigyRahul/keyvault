# PRD: Day 1-2 Authentication Foundation & Project Setup

## Introduction/Overview

**Feature Name:** Authentication Foundation & Project Setup
**Timeline:** Day 1-2 of 21-day MVP Sprint
**Owner:** Development Team

This PRD covers the foundational authentication system for KeyVault.sh, a zero-knowledge API key management platform. The goal is to establish a secure, production-ready authentication layer using Better Auth, supporting multiple sign-in methods (Email/Password, Google OAuth, GitHub OAuth, Email OTP) with a beautiful, accessible UI built with shadcn/ui components.

**Problem Statement:**
Users need a secure way to create accounts and access the KeyVault application. The authentication system must be:
- Secure (industry-standard encryption, session management)
- User-friendly (multiple sign-in options, smooth UX)
- Production-ready (email verification, password reset, rate limiting)
- Team-ready (foundation for multi-user organizations)

## Goals

1. **Complete Authentication System:** Users can sign up, sign in, sign out, verify email, and reset password
2. **Multiple Auth Methods:** Support Email/Password, Google OAuth, GitHub OAuth, and Email OTP
3. **Production Database:** Prisma + PostgreSQL (Neon) with proper schema and migrations
4. **Email Infrastructure:** Nodemailer + GoDaddy SMTP for transactional emails (verification, OTP, password reset)
5. **Protected Routes:** Middleware-based route protection with automatic redirects
6. **Theme System:** Dark/light mode with next-themes
7. **Professional UI:** Complete auth pages using shadcn/ui components
8. **Project Structure:** Scalable folder structure ready for team features (Days 3-21)

## User Stories

### Primary User Stories

**US-1: Sign Up with Email**
- **As a** new user
- **I want to** create an account with email and password
- **So that** I can securely access KeyVault and store my API keys

**Acceptance Criteria:**
- [ ] User can navigate to /sign-up page
- [ ] Form validates email format and password strength (min 8 chars, 1 uppercase, 1 number)
- [ ] Form shows clear error messages for invalid input
- [ ] Successful signup creates user in database and sends verification email
- [ ] User is redirected to /verify-email page with instructions
- [ ] Verification email contains clickable link that expires in 24 hours

**US-2: Sign In with Email**
- **As a** registered user
- **I want to** sign in with my email and password
- **So that** I can access my vault

**Acceptance Criteria:**
- [ ] User can navigate to /sign-in page
- [ ] Form shows error for invalid credentials
- [ ] Successful sign-in redirects to dashboard
- [ ] User with unverified email sees "Please verify your email" message
- [ ] Session persists across browser refreshes
- [ ] "Remember me" checkbox extends session duration

**US-3: Sign In with Google**
- **As a** new or existing user
- **I want to** sign in with my Google account
- **So that** I don't have to create/remember another password

**Acceptance Criteria:**
- [ ] "Sign in with Google" button visible on /sign-in and /sign-up pages
- [ ] Clicking button opens Google OAuth consent screen
- [ ] After consent, user is created (if new) or signed in (if existing)
- [ ] Email from Google is automatically verified
- [ ] User is redirected to dashboard

**US-4: Sign In with GitHub**
- **As a** developer
- **I want to** sign in with my GitHub account
- **So that** I can quickly access KeyVault with my developer identity

**Acceptance Criteria:**
- [ ] "Sign in with GitHub" button visible on /sign-in and /sign-up pages
- [ ] Clicking button opens GitHub OAuth authorization
- [ ] After authorization, user is created (if new) or signed in (if existing)
- [ ] Email from GitHub is automatically verified
- [ ] User is redirected to dashboard

**US-5: Sign In with Email OTP**
- **As a** user who prefers passwordless auth
- **I want to** receive a one-time code via email
- **So that** I can sign in without remembering a password

**Acceptance Criteria:**
- [ ] "Sign in with email code" option available on /sign-in
- [ ] User enters email and receives 6-digit OTP within 30 seconds
- [ ] OTP is valid for 10 minutes
- [ ] Invalid OTP shows clear error message
- [ ] After 3 failed attempts, new OTP must be requested
- [ ] Successful OTP verification signs user in and redirects to dashboard

**US-6: Email Verification**
- **As a** new user who signed up with email
- **I want to** verify my email address
- [ ] So my account is fully activated

**Acceptance Criteria:**
- [ ] Verification email sent immediately after signup
- [ ] Email contains verification link that expires in 24 hours
- [ ] Clicking link marks email as verified
- [ ] User can request new verification email if expired
- [ ] Verified users see confirmation message

**US-7: Password Reset**
- **As a** user who forgot their password
- **I want to** reset it via email
- **So that** I can regain access to my account

**Acceptance Criteria:**
- [ ] "Forgot password?" link on /sign-in page
- [ ] User enters email and receives reset link/OTP
- [ ] Reset link/OTP expires in 15 minutes
- [ ] User can set new password meeting strength requirements
- [ ] Successful reset signs user in automatically
- [ ] Old password no longer works

### Secondary User Stories

**US-8: Dark Mode Toggle**
- **As a** user
- **I want to** switch between light and dark themes
- **So that** I can use the app comfortably in any lighting condition

**Acceptance Criteria:**
- [ ] Theme toggle button visible in top-right of auth pages
- [ ] Supports Light, Dark, and System (auto) modes
- [ ] Preference persists across sessions
- [ ] No flash of unstyled content on page load

**US-9: Protected Routes**
- **As a** non-authenticated user
- **I want to** be redirected to sign-in when accessing protected pages
- **So that** I'm prompted to authenticate

**Acceptance Criteria:**
- [ ] Middleware checks authentication for /dashboard/* routes
- [ ] Unauthenticated users redirected to /sign-in with return URL
- [ ] After successful sign-in, user returns to intended page
- [ ] Authenticated users cannot access /sign-in or /sign-up (redirect to /dashboard)

## Functional Requirements

### FR-1: Database Schema (Prisma)

**Requirement:** Create Prisma schema with Better Auth required tables

**Tables:**
```prisma
// Core Better Auth tables (auto-generated by Better Auth CLI)
model User {
  id            String    @id @default(cuid())
  name          String?
  email         String    @unique
  emailVerified Boolean   @default(false)
  image         String?
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  // Relations
  accounts      Account[]
  sessions      Session[]
}

model Session {
  id        String   @id @default(cuid())
  userId    String
  expiresAt DateTime
  token     String   @unique
  ipAddress String?
  userAgent String?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model Account {
  id                String  @id @default(cuid())
  userId            String
  type              String  // oauth, email
  provider          String  // google, github, email
  providerAccountId String?
  refresh_token     String?
  access_token      String?
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
}

model Verification {
  id         String   @id @default(cuid())
  identifier String   // email
  value      String   // OTP or token
  expiresAt  DateTime
  createdAt  DateTime @default(now())

  @@unique([identifier, value])
}
```

**Implementation Steps:**
1. Install Prisma: `bun add prisma @prisma/client @prisma/extension-accelerate`
2. Install dev dependencies: `bun add -D tsx dotenv`
3. Initialize Prisma: `bunx prisma init --datasource-provider postgresql`
4. Create `prisma.config.ts` with dotenv import
5. Configure DATABASE_URL in `.env` (use provided Neon connection string)
6. Run Better Auth schema generator: `bunx @better-auth/cli generate`
7. Create migration: `bunx prisma migrate dev --name init`
8. Generate Prisma Client: `bunx prisma generate`

### FR-2: Better Auth Configuration

**Requirement:** Set up Better Auth with all authentication methods

**File Location:** `lib/auth.ts`

**Configuration:**
```typescript
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { emailOTP } from "better-auth/plugins";
import prisma from "@/lib/db";
import { sendEmail } from "@/lib/email";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      redirectURI: `${process.env.BETTER_AUTH_URL}/api/auth/callback/google`,
    },
    github: {
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      redirectURI: `${process.env.BETTER_AUTH_URL}/api/auth/callback/github`,
    },
  },

  plugins: [
    emailOTP({
      async sendVerificationOTP({ email, otp, type }) {
        // Use Next.js after() to send email without blocking
        await sendEmail({
          to: email,
          subject: type === "sign-in" ? "Your sign-in code" :
                   type === "email-verification" ? "Verify your email" :
                   "Reset your password",
          html: getEmailTemplate(type, otp),
        });
      },
      otpLength: 6,
      expiresIn: 600, // 10 minutes
      allowedAttempts: 3,
    }),
  ],

  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // 1 day
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60, // 5 minutes
    },
  },

  rateLimit: {
    enabled: true,
    window: 60, // 1 minute
    max: 10, // 10 requests per minute
  },
});
```

**Environment Variables Required:**
```env
# Better Auth
BETTER_AUTH_SECRET=<generated-secret>
BETTER_AUTH_URL=http://localhost:3000

# Database
DATABASE_URL=<neon-postgres-url>

# Google OAuth
GOOGLE_CLIENT_ID=1002988778487-88mbdgf49e2ooman9094713avnsbmtr4.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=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

# GitHub OAuth (TO BE CREATED)
GITHUB_CLIENT_ID=<to-be-created>
GITHUB_CLIENT_SECRET=<to-be-created>

# Email (GoDaddy SMTP)
SMTP_HOST=smtpout.secureserver.net
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=<your-godaddy-email>
SMTP_PASS=<your-godaddy-password>
```

### FR-3: Email Service (Nodemailer)

**Requirement:** Configure nodemailer with GoDaddy SMTP for transactional emails

**File Location:** `lib/email.ts`

**Implementation:**
```typescript
import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";

const mailConfig: SMTPTransport.Options = {
  host: process.env.SMTP_HOST || 'smtpout.secureserver.net',
  port: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 465,
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
  tls: {
    rejectUnauthorized: true,
    minVersion: 'TLSv1.2',
  },
};

export const transporter = nodemailer.createTransport(mailConfig);

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail({ to, subject, html }: SendEmailOptions) {
  try {
    const info = await transporter.sendMail({
      from: `"KeyVault" <${process.env.SMTP_USER}>`,
      to,
      subject,
      html,
    });

    console.log("Email sent:", info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error("Email error:", error);
    return { success: false, error };
  }
}
```

**Use Next.js `after()` for non-blocking emails:**
```typescript
import { after } from "next/server";

// In your auth handler
after(async () => {
  await sendEmail({
    to: user.email,
    subject: "Verify your email",
    html: verificationEmailTemplate(token),
  });
});
```

### FR-4: Auth API Route Handler

**Requirement:** Mount Better Auth handler at `/api/auth/[...all]/route.ts`

**File Location:** `app/api/auth/[...all]/route.ts`

**Implementation:**
```typescript
import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

export const { POST, GET } = toNextJsHandler(auth);
```

### FR-5: Auth Client (React)

**Requirement:** Create type-safe client for frontend auth operations

**File Location:** `lib/auth-client.ts`

**Implementation:**
```typescript
import { createAuthClient } from "better-auth/react";
import { emailOTPClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  plugins: [emailOTPClient()],
});

export const {
  signIn,
  signUp,
  signOut,
  useSession,
  emailOtp,
  forgetPassword,
} = authClient;
```

### FR-6: Folder Structure

**Requirement:** Create scalable folder structure

```
keyvault/
├── app/
│   ├── (auth)/                    # Auth route group (no layout chrome)
│   │   ├── sign-in/
│   │   │   └── page.tsx           # Sign-in page
│   │   ├── sign-up/
│   │   │   └── page.tsx           # Sign-up page
│   │   ├── verify-email/
│   │   │   └── page.tsx           # Email verification page
│   │   ├── forgot-password/
│   │   │   └── page.tsx           # Password reset request
│   │   ├── reset-password/
│   │   │   └── page.tsx           # Password reset form
│   │   └── layout.tsx             # Auth layout (centered, theme toggle)
│   │
│   ├── (dashboard)/               # Dashboard route group (with sidebar)
│   │   ├── dashboard/
│   │   │   └── page.tsx           # Main dashboard (placeholder)
│   │   └── layout.tsx             # Dashboard layout (sidebar, header)
│   │
│   ├── api/
│   │   └── auth/
│   │       └── [...all]/
│   │           └── route.ts       # Better Auth handler
│   │
│   ├── layout.tsx                 # Root layout (ThemeProvider)
│   ├── globals.css                # Global styles + theme
│   └── page.tsx                   # Landing page (redirects to /sign-in or /dashboard)
│
├── components/
│   ├── ui/                        # shadcn/ui components (auto-generated)
│   ├── auth/
│   │   ├── sign-in-form.tsx       # Sign-in form component
│   │   ├── sign-up-form.tsx       # Sign-up form component
│   │   ├── oauth-buttons.tsx      # Google/GitHub buttons
│   │   ├── email-otp-form.tsx     # OTP input form
│   │   └── password-reset-form.tsx
│   ├── theme-provider.tsx         # next-themes provider
│   └── theme-toggle.tsx           # Dark mode toggle button
│
├── lib/
│   ├── auth.ts                    # Better Auth server config
│   ├── auth-client.ts             # Better Auth React client
│   ├── db.ts                      # Prisma client singleton
│   ├── email.ts                   # Nodemailer config
│   ├── email-templates.ts         # HTML email templates
│   └── utils.ts                   # cn() utility (from shadcn)
│
├── prisma/
│   ├── schema.prisma              # Database schema
│   └── migrations/                # Migration files
│
├── .env                           # Environment variables (gitignored)
├── .env.example                   # Example env file (committed)
└── proxy.ts                       # Route protection (Next.js 16 convention)
```

### FR-7: Route Protection Proxy (Next.js 16)

**Requirement:** Protect dashboard routes, redirect based on auth status

**File Location:** `proxy.ts` (Next.js 16+ uses `proxy.ts` instead of deprecated `middleware.ts`)

**Implementation:**
```typescript
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const publicRoutes = ["/sign-in", "/sign-up", "/forgot-password", "/reset-password", "/verify-email"];
const authRoutes = ["/sign-in", "/sign-up"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Check if user has session token
  const sessionToken = request.cookies.get("better-auth.session_token")?.value;
  const isAuthenticated = !!sessionToken;

  // If authenticated and trying to access auth pages, redirect to dashboard
  if (isAuthenticated && authRoutes.includes(pathname)) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // If not authenticated and trying to access protected route, redirect to sign-in
  if (!isAuthenticated && !publicRoutes.includes(pathname) && pathname.startsWith("/dashboard")) {
    const signInUrl = new URL("/sign-in", request.url);
    signInUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico).*)",
  ],
};
```

### FR-8: Theme System (next-themes)

**Requirement:** Dark/light mode with system preference support

**Installation:**
```bash
bun add next-themes
```

**Theme Provider:** `components/theme-provider.tsx`
```typescript
"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"

export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>
}
```

**Root Layout Update:** `app/layout.tsx`
```typescript
import { ThemeProvider } from "@/components/theme-provider"

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}
```

**Theme Toggle Component:** `components/theme-toggle.tsx`
```typescript
"use client"

import * as React from "react"
import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export function ThemeToggle() {
  const { setTheme } = useTheme()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon">
          <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
          <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
          <span className="sr-only">Toggle theme</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => setTheme("light")}>
          Light
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("dark")}>
          Dark
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("system")}>
          System
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
```

### FR-9: shadcn/ui Components

**Requirement:** Install necessary shadcn/ui components

**Components to install:**
```bash
bunx --bun shadcn@latest add button
bunx --bun shadcn@latest add input
bunx --bun shadcn@latest add label
bunx --bun shadcn@latest add card
bunx --bun shadcn@latest add form
bunx --bun shadcn@latest add dropdown-menu
bunx --bun shadcn@latest add separator
bunx --bun shadcn@latest add toast
bunx --bun shadcn@latest add alert
```

### FR-10: Sign-Up Page

**Requirement:** Beautiful, accessible sign-up page with email/password and OAuth

**File Location:** `app/(auth)/sign-up/page.tsx`

**Features:**
- Email + password form with validation
- Password strength indicator
- "Sign up with Google" button
- "Sign up with GitHub" button
- "Or sign in with email code" link (opens OTP modal)
- Link to /sign-in for existing users
- Theme toggle in top-right
- Loading states on all buttons
- Error messages inline and via toast

**Validation Rules:**
- Email: Valid email format
- Password: Min 8 characters, 1 uppercase, 1 number, 1 special char
- Name: Optional but recommended

### FR-11: Sign-In Page

**Requirement:** Sign-in page with multiple auth methods

**File Location:** `app/(auth)/sign-in/page.tsx`

**Features:**
- Email + password form
- "Forgot password?" link
- "Sign in with Google" button
- "Sign in with GitHub" button
- "Or sign in with email code" link (opens OTP modal)
- Link to /sign-up for new users
- "Remember me" checkbox
- Loading states
- Error handling

### FR-12: Email OTP Flow

**Requirement:** Passwordless sign-in with 6-digit OTP

**Components:**
1. OTP request modal (enter email)
2. OTP verification modal (enter 6-digit code)
3. Auto-focus on OTP inputs
4. Resend code button (disabled for 60 seconds after send)
5. Visual countdown timer

**Flow:**
1. User clicks "Sign in with email code"
2. Modal opens, user enters email
3. OTP sent via nodemailer
4. User enters 6-digit code
5. Code verified, user signed in

### FR-13: Email Templates

**Requirement:** Professional HTML email templates

**File Location:** `lib/email-templates.ts`

**Templates needed:**
1. Verification email (with clickable link)
2. Sign-in OTP (with 6-digit code)
3. Password reset (with link or OTP)
4. Welcome email (after verification)

**Design:**
- Responsive HTML
- Inline CSS (for email clients)
- Brand colors from theme
- Clear call-to-action buttons
- Expiry time clearly stated

## Non-Goals (Out of Scope for Day 1-2)

1. Master password flow (Day 3-4)
2. Organization creation (Day 5-7)
3. Secret storage (Day 5-7)
4. Team invites (Day 8-10)
5. Audit logging (Day 11-14)
6. 2FA/TOTP (Future)
7. Billing/Stripe (Day 18-21)
8. CLI tool (Phase 2)
9. Mobile responsiveness polish (can be basic for now)
10. Accessibility audit (will do in Polish phase)

## Design Considerations

### UI/UX Guidelines

**Design System:**
- Use provided OKLCH color variables (already in globals.css)
- Follow shadcn/ui component patterns
- Maintain consistent spacing (4, 8, 16, 24, 32px scale)
- Use Tailwind utility classes exclusively

**Typography:**
- Headings: font-semibold
- Body: font-normal
- Labels: font-medium text-sm
- Error text: text-destructive text-sm

**Auth Page Layout:**
- Centered card (max-w-md)
- Subtle background pattern or gradient
- Theme toggle fixed top-right
- Logo centered above card
- Footer with links (Terms, Privacy)

**Forms:**
- Labels above inputs
- Required fields marked with asterisk
- Error messages below inputs (text-destructive)
- Success states with green checkmark
- Loading states disable form and show spinner

**Buttons:**
- Primary: variant="default" (for main CTA)
- Secondary: variant="outline" (for OAuth)
- Destructive: variant="destructive" (for errors/cancel)
- Full width on mobile, auto on desktop

### Responsive Design

**Breakpoints:**
- Mobile: < 640px (full-width cards, stacked buttons)
- Tablet: 640px - 1024px (centered card, side-by-side OAuth)
- Desktop: > 1024px (max-w-md card, optimal spacing)

**Mobile Considerations:**
- Touch-friendly button sizes (min 44x44px)
- Adequate spacing between interactive elements
- Avoid modals on mobile (use full-screen sheets if needed)

## Technical Considerations

### Security Best Practices

**Authentication:**
- Passwords hashed with Argon2id (Better Auth default)
- Session tokens are httpOnly, secure, sameSite cookies
- CSRF protection enabled (Better Auth default)
- Rate limiting on auth endpoints (10 req/min)

**Email OTP:**
- 6-digit codes (1M combinations)
- 10-minute expiry
- 3 attempts max before requiring new OTP
- Stored hashed in database

**OAuth:**
- Use environment-specific redirect URIs
- Validate state parameter (Better Auth handles this)
- Store minimal user data (email, name, avatar)

**Database:**
- Use connection pooling (Neon handles this)
- Sanitize inputs (Prisma prevents SQL injection)
- Index frequently queried fields (email, session token)

### Performance

**Optimization:**
- Use Server Components where possible (auth pages can be client components)
- Lazy load email templates (dynamic import)
- Use `after()` for emails (non-blocking)
- Optimize bundle size (tree-shake unused code)

**Caching:**
- Session cached in cookie for 5 minutes (Better Auth default)
- No page-level caching for auth pages (always fresh)

### Error Handling

**Error Categories:**
1. Validation errors (client-side): Show inline below input
2. Auth errors (wrong password): Show in toast + inline
3. Network errors: Retry button + toast
4. Server errors: Generic "Something went wrong" + error ID for debugging

**Error Messages:**
- User-friendly, actionable
- Avoid technical jargon
- Suggest next steps (e.g., "Try signing in with Google instead")

### Logging

**What to log:**
- All auth attempts (success/failure)
- Email sends (success/failure)
- OAuth flows
- Errors with stack traces

**Where to log:**
- Development: console.log
- Production: (Future: Sentry, LogSnag)

### Environment Variables

**Required for Day 1-2:**
```env
# App
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Better Auth
BETTER_AUTH_SECRET=<generate with: openssl rand -base64 32>
BETTER_AUTH_URL=http://localhost:3000

# Database
DATABASE_URL=postgresql://neondb_owner:npg_AnCkbyMt36hO@ep-lively-fog-a10t17ts-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require

# Google OAuth
GOOGLE_CLIENT_ID=1002988778487-88mbdgf49e2ooman9094713avnsbmtr4.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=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

# GitHub OAuth (CREATE TODAY)
GITHUB_CLIENT_ID=<create at https://github.com/settings/developers>
GITHUB_CLIENT_SECRET=<create at https://github.com/settings/developers>

# Email (GoDaddy SMTP)
SMTP_HOST=smtpout.secureserver.net
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=<your-godaddy-email>
SMTP_PASS=<your-godaddy-app-password>
```

**Create `.env.example`:**
Copy `.env` but replace actual values with placeholders

## Success Metrics

### Day 1-2 Completion Criteria

**Functional:**
- [ ] User can sign up with email/password
- [ ] User can sign in with email/password
- [ ] User can sign in with Google OAuth
- [ ] User can sign in with GitHub OAuth
- [ ] User can sign in with email OTP
- [ ] User can verify email via link
- [ ] User can reset password via email
- [ ] User can toggle dark/light theme
- [ ] Protected routes redirect to sign-in
- [ ] Authenticated users cannot access sign-in/sign-up pages
- [ ] Session persists across browser refresh

**Technical:**
- [ ] Prisma migrations run successfully
- [ ] Better Auth generates schema correctly
- [ ] All environment variables configured
- [ ] Emails send successfully via nodemailer
- [ ] No TypeScript errors
- [ ] No console errors in browser
- [ ] Lighthouse Accessibility score > 90

**Quality:**
- [ ] All forms have proper validation
- [ ] All error states handled gracefully
- [ ] Loading states on all async operations
- [ ] Mobile responsive (basic)
- [ ] Code follows project conventions
- [ ] No hardcoded secrets in code

### Performance Targets

- [ ] Sign-up flow: < 2 seconds (excluding email send)
- [ ] Sign-in flow: < 1 second
- [ ] OAuth flow: < 3 seconds (including redirects)
- [ ] Email delivery: < 30 seconds
- [ ] Page load (FCP): < 1.5 seconds

### User Experience

- [ ] Forms provide instant feedback (validation on blur)
- [ ] Success/error toasts are clear and actionable
- [ ] OAuth buttons clearly labeled with provider logos
- [ ] No jargon in user-facing text
- [ ] Consistent spacing and alignment

## Open Questions

1. **GitHub OAuth:** Do you have a GitHub OAuth app already, or should we create one during implementation?
   - **Action:** If not created, provide instructions in implementation

2. **GoDaddy Email:** What is the actual SMTP_USER and SMTP_PASS?
   - **Action:** User to provide before email testing

3. **Domain:** Is there a production domain yet, or only localhost for now?
   - **Action:** If yes, update BETTER_AUTH_URL and redirect URIs

4. **Email Sender Name:** What should the "From" name be in emails? (Currently "KeyVault")
   - **Action:** Confirm or change

5. **Welcome Email:** Should we send a welcome email after successful signup?
   - **Decision:** Nice to have, but not required for MVP

6. **Password Requirements:** Are the requirements too strict? (min 8, uppercase, number, special)
   - **Decision:** Keep strict for security-focused product

7. **Session Duration:** Is 7 days appropriate, or should it be longer/shorter?
   - **Decision:** 7 days is good, user can "remember me" for 30 days

## Implementation Checklist

### Phase 1: Foundation (Estimated: 2-3 hours)

- [ ] Update globals.css with provided theme
- [ ] Install Prisma and dependencies
- [ ] Initialize Prisma with Neon database
- [ ] Create Prisma schema (use Better Auth CLI)
- [ ] Run migrations
- [ ] Create `.env` with all required variables
- [ ] Create `.env.example`
- [ ] Test database connection

### Phase 2: Auth Backend (Estimated: 2-3 hours)

- [ ] Install Better Auth and plugins
- [ ] Create `lib/db.ts` (Prisma singleton)
- [ ] Create `lib/auth.ts` (Better Auth config)
- [ ] Create `lib/auth-client.ts` (React client)
- [ ] Create API route handler `/api/auth/[...all]/route.ts`
- [ ] Test auth endpoints with Postman/Thunder Client

### Phase 3: Email Setup (Estimated: 1-2 hours)

- [ ] Install nodemailer and types
- [ ] Create `lib/email.ts` with GoDaddy config
- [ ] Create `lib/email-templates.ts` with HTML templates
- [ ] Test email sending (send test email to yourself)
- [ ] Verify emails arrive in inbox (check spam folder)

### Phase 4: Theme System (Estimated: 30 minutes)

- [ ] Install next-themes
- [ ] Create `components/theme-provider.tsx`
- [ ] Create `components/theme-toggle.tsx`
- [ ] Update root layout with ThemeProvider
- [ ] Test theme switching works

### Phase 5: UI Components (Estimated: 1 hour)

- [ ] Install shadcn/ui components (button, input, label, card, form, etc.)
- [ ] Verify components render correctly
- [ ] Test dark mode styling

### Phase 6: Auth Pages (Estimated: 4-5 hours)

- [ ] Create auth layout `app/(auth)/layout.tsx`
- [ ] Create sign-up page `app/(auth)/sign-up/page.tsx`
- [ ] Create sign-in page `app/(auth)/sign-in/page.tsx`
- [ ] Create OAuth buttons component `components/auth/oauth-buttons.tsx`
- [ ] Create email OTP flow `components/auth/email-otp-form.tsx`
- [ ] Create forgot password page `app/(auth)/forgot-password/page.tsx`
- [ ] Create reset password page `app/(auth)/reset-password/page.tsx`
- [ ] Create verify email page `app/(auth)/verify-email/page.tsx`

### Phase 7: Protected Routes (Estimated: 1 hour)

- [ ] Create dashboard layout `app/(dashboard)/layout.tsx`
- [ ] Create placeholder dashboard page `app/(dashboard)/dashboard/page.tsx`
- [ ] Create proxy for route protection (`proxy.ts` - Next.js 16 convention)
- [ ] Test redirect flows

### Phase 8: Testing & Polish (Estimated: 2-3 hours)

- [ ] Test complete sign-up flow (email/password)
- [ ] Test complete sign-in flow (email/password)
- [ ] Test Google OAuth flow
- [ ] Test GitHub OAuth flow
- [ ] Test email OTP flow
- [ ] Test email verification flow
- [ ] Test password reset flow
- [ ] Test protected route redirects
- [ ] Test theme toggle persistence
- [ ] Fix any bugs found
- [ ] Verify no TypeScript errors
- [ ] Verify no console errors
- [ ] Test mobile responsiveness (basic)

### Phase 9: Documentation (Estimated: 1 hour)

- [ ] Update README with setup instructions
- [ ] Document environment variables
- [ ] Add architecture diagram (optional)
- [ ] Write deployment notes

---

## Appendix

### Useful Commands Reference

```bash
# Prisma
bunx prisma init --datasource-provider postgresql
bunx prisma migrate dev --name init
bunx prisma generate
bunx prisma studio  # Open database GUI

# Better Auth
bunx @better-auth/cli generate  # Generate schema
bunx @better-auth/cli migrate   # Run migrations (Kysely only)

# shadcn/ui
bunx --bun shadcn@latest add <component-name>

# Development
bun dev                # Start dev server
bun run build          # Build for production
bun run start          # Start production server

# Environment
openssl rand -base64 32  # Generate BETTER_AUTH_SECRET
```

### GitHub OAuth App Setup

1. Go to https://github.com/settings/developers
2. Click "New OAuth App"
3. Fill in:
   - Application name: KeyVault.sh (Development)
   - Homepage URL: http://localhost:3000
   - Authorization callback URL: http://localhost:3000/api/auth/callback/github
4. Click "Register application"
5. Copy Client ID to .env as GITHUB_CLIENT_ID
6. Click "Generate a new client secret"
7. Copy secret to .env as GITHUB_CLIENT_SECRET

### Email Template Example

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verify your email</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f9fafb;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td style="padding: 40px 0; text-align: center;">
        <table role="presentation" style="width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 24px; text-align: center;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 600; color: #111827;">Verify your email</h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding: 0 40px 40px;">
              <p style="margin: 0 0 24px; font-size: 16px; line-height: 24px; color: #4b5563;">
                Thanks for signing up for KeyVault! Please verify your email address by clicking the button below.
              </p>
              <table role="presentation" style="width: 100%;">
                <tr>
                  <td style="text-align: center; padding: 24px 0;">
                    <a href="{{verificationLink}}" style="display: inline-block; padding: 12px 32px; background-color: #ea580c; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 500; font-size: 16px;">
                      Verify Email
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin: 24px 0 0; font-size: 14px; line-height: 20px; color: #6b7280;">
                This link will expire in 24 hours. If you didn't create an account, you can safely ignore this email.
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px; background-color: #f9fafb; border-top: 1px solid #e5e7eb; border-radius: 0 0 8px 8px;">
              <p style="margin: 0; font-size: 12px; line-height: 16px; color: #9ca3af; text-align: center;">
                &copy; 2025 KeyVault. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

**End of PRD**

This document should be treated as the source of truth for Day 1-2 implementation. Any deviations or questions should be documented in the "Open Questions" section and discussed with the team before proceeding.
