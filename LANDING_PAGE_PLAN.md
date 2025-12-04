# KeyVault Landing Page Implementation Plan

## Overview

Build a stunning, modern SaaS landing page for keyvault.sh with rich micro-interactions inspired by reference designs (Water, Nova, Moneo, Lumina). The page will match existing design patterns while introducing enhanced visual effects.

---

## Design System Analysis (From Codebase)

### Fonts
- **Sans**: `Geist` (primary body text)
- **Serif**: `'Cormorant Garamond'` (hero headlines, accent text)
- **Mono**: `'Space Mono'` (code snippets)

### Color Palette (Dark Theme - Primary)
```css
--background: oklch(0.1626 0.0082 181.7283)  /* Deep dark green-gray */
--foreground: oklch(0.9786 0.0216 167.4933)  /* Near-white */
--primary: oklch(0.7729 0.1535 163.2231)     /* Vibrant green */
--card: oklch(0.2471 0.0128 170.4896)        /* Dark card */
--muted-foreground: oklch(0.7137 0.0192 261.3246)
--border: oklch(0.3729 0.0306 259.7328)
```

### Typography Patterns
- Hero headings: `text-4xl md:text-5xl lg:text-6xl xl:text-7xl font-serif font-semibold leading-tight tracking-tight`
- Gradient accent: Italic serif with primary color
- Body text: `text-muted-foreground text-lg`

### Existing Animation Classes
- `.animate-element` - fadeSlideIn with blur
- `.animate-slide-right` - slideRightIn with blur
- `.animate-delay-100` through `.animate-delay-1000`

---

## Required shadcn Components

### Already Installed
- Button, Card, Badge, Tabs, Dialog, Tooltip, Avatar, Separator

### Need to Add
```bash
bunx --bun shadcn@latest add accordion
bunx --bun shadcn@latest add carousel
bunx --bun shadcn@latest add navigation-menu
bunx --bun shadcn@latest add aspect-ratio
```

---

## Page Structure

### Route: `/` (app/page.tsx)

Replace current redirect-only page with full landing page component.

---

## Section Breakdown

### 1. Navigation Bar
**File**: `components/landing/navbar.tsx`

**Features**:
- Sticky header with backdrop blur on scroll
- Logo (KeyVault text mark)
- Nav links: Features, Pricing, Security, Docs
- CTA buttons: Sign In (ghost), Get Started (primary)
- Theme toggle (existing component)
- Mobile hamburger menu

**Micro-interactions**:
- Navbar background opacity transitions on scroll
- Hover underline animations on nav links
- Button hover scale effect

### 2. Hero Section
**File**: `components/landing/hero-section.tsx`

**Layout** (inspired by Water/Moneo screenshots):
- Full viewport height (min-h-screen)
- Dark gradient background with subtle grid pattern
- Green glow/blur orbs behind content
- Split content: left text, right product mockup

**Content**:
```
Tagline Badge: "Zero-knowledge encryption for teams"

Headline:
"Your API keys deserve
*better protection*" (italic serif gradient)

Subheadline:
"Client-side encryption means we literally cannot see your secrets.
Built for teams who take security seriously."

CTAs:
- Primary: "Start Free" with arrow icon
- Secondary: "Watch Demo" with play icon

Social proof strip:
- "Trusted by 500+ teams"
- GitHub stars badge
- "SOC 2 Compliant" badge
```

**Visuals**:
- Dashboard mockup showing encrypted secrets UI
- Floating cards with glassmorphism
- Animated light rays (reuse LightRays component)

**Micro-interactions**:
- Staggered fade-in animations
- Floating parallax effect on mockup
- Gradient text shimmer animation
- Button hover with glow effect

### 3. Logos/Trust Bar
**File**: `components/landing/trust-bar.tsx`

**Content**:
- "Trusted by developers at" text
- Grayscale company logos (generic tech company icons)
- Infinite scroll animation

### 4. Features Grid
**File**: `components/landing/features-section.tsx`

**Layout**:
- Heading: "Everything you need for *secure secrets*"
- 2x3 grid of feature cards on desktop, 1 col on mobile

**Feature Cards**:
1. **Zero-Knowledge Encryption**
   - Icon: Shield with lock
   - "Client-side encryption. We never see your secrets."

2. **Team Collaboration**
   - Icon: Users
   - "Role-based access. Invite teammates securely."

3. **Environment Management**
   - Icon: Layers
   - "Dev, staging, production. Organized per project."

4. **Audit Logs**
   - Icon: ClipboardList
   - "Track every access. Know who viewed what, when."

5. **.env Import**
   - Icon: FileUp
   - "Bulk import from .env files in seconds."

6. **CLI & SDK** (Coming Soon badge)
   - Icon: Terminal
   - "Integrate with your workflow. Rust CLI coming soon."

**Card Style** (glassmorphism):
```css
bg-card/50 backdrop-blur-sm border border-border/50
hover:border-primary/30 hover:bg-card/80
transition-all duration-300
```

**Micro-interactions**:
- Cards fade in with stagger on scroll
- Hover: slight lift + border glow
- Icon subtle bounce on hover

### 5. How It Works
**File**: `components/landing/how-it-works.tsx`

**Layout**: 3-step horizontal timeline on desktop, vertical on mobile

**Steps**:
1. **Create your vault** - "Set a master password. Your encryption key is derived locally."
2. **Add your secrets** - "API keys are encrypted before leaving your browser."
3. **Collaborate securely** - "Invite team members. Keys are shared via RSA."

**Visuals**:
- Connected nodes with animated lines
- Subtle pulse animation on active step

### 6. Security Deep Dive
**File**: `components/landing/security-section.tsx`

**Layout**: Split - left text, right encryption diagram

**Content**:
```
Badge: "Security First"
Headline: "We literally *cannot* see your keys"
Body: Explain 3-layer encryption (Master Password → Personal Vault → Project Keys)
```

**Diagram**: Animated flow showing encryption layers

### 7. Pricing Section
**File**: `components/landing/pricing-section.tsx`

**Data Source**: Import from `lib/billing/plans.ts`

**Layout**:
- Toggle: Monthly / Yearly (with discount badge)
- 4-column grid (Free, Pro, Team, Team+)

**Card Style**:
- Popular plan (Team) highlighted with primary border + glow
- Current user plan badge if signed in

**Features per plan** (from PLAN_LIMITS):
- Organizations limit
- Projects limit
- Secrets limit
- Team members
- Audit retention
- Checkmarks for boolean features

**CTA**:
- Free: "Get Started"
- Paid: "Start 14-Day Trial" (reference TRIAL_PERIOD_DAYS)

**Micro-interactions**:
- Price number counter animation on toggle
- Card hover lift effect
- Popular badge pulse

### 8. Testimonials
**File**: `components/landing/testimonials.tsx`

**Layout**: Carousel with 3 visible cards, auto-advance

**Style**: Glassmorphism cards with avatar, quote, name, role

**Content** (placeholder):
```
"KeyVault replaced our scattered .env files. The zero-knowledge architecture means we finally have real security."
— Sarah Chen, CTO at TechStartup

"Onboarding new devs used to be a nightmare. Now it's just an invite link."
— Marcus Johnson, Engineering Lead

"The audit logs saved us during our SOC 2 audit. Everything documented."
— Priya Patel, Security Engineer
```

**Micro-interactions**:
- Smooth carousel transitions
- Quote marks animation
- Avatar scale on hover

### 9. CTA Section
**File**: `components/landing/cta-section.tsx`

**Layout**: Full-width dark section with gradient overlay

**Content**:
```
Headline: "Ready to secure your secrets?"
Subhead: "Join 500+ teams who trust KeyVault"
CTA: "Get Started Free" button (large, glowing)
Note: "No credit card required"
```

**Background**: Animated gradient mesh or light rays

### 10. Footer
**File**: `components/landing/footer.tsx`

**Layout**: 4-column grid + bottom bar

**Columns**:
1. **KeyVault** - Logo, tagline, social links
2. **Product** - Features, Pricing, Security, Changelog
3. **Resources** - Documentation, API Reference, Status
4. **Company** - About, Blog, Careers, Contact

**Bottom bar**: Copyright, Privacy Policy, Terms of Service

---

## File Structure

```
app/
  page.tsx                    # Landing page (replace redirect)
  (marketing)/
    layout.tsx                # Marketing layout (optional)

components/
  landing/
    navbar.tsx
    hero-section.tsx
    trust-bar.tsx
    features-section.tsx
    how-it-works.tsx
    security-section.tsx
    pricing-section.tsx
    testimonials.tsx
    cta-section.tsx
    footer.tsx

    # Sub-components
    feature-card.tsx
    pricing-card.tsx
    testimonial-card.tsx
    gradient-text.tsx
    glow-button.tsx
    section-heading.tsx
    animated-counter.tsx
```

---

## Animation Utilities

### New CSS in globals.css
```css
/* Gradient text animation */
@keyframes shimmer {
  0% { background-position: -200% center; }
  100% { background-position: 200% center; }
}

.text-gradient-animate {
  background: linear-gradient(
    90deg,
    var(--primary) 0%,
    var(--foreground) 50%,
    var(--primary) 100%
  );
  background-size: 200% auto;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: shimmer 3s linear infinite;
}

/* Glow effect */
.glow-primary {
  box-shadow: 0 0 20px rgba(var(--primary), 0.3),
              0 0 40px rgba(var(--primary), 0.2);
}

/* Float animation */
@keyframes float {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-10px); }
}

.animate-float {
  animation: float 4s ease-in-out infinite;
}
```

### Framer Motion Variants
```typescript
// Stagger children
export const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  }
};

export const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: "easeOut" }
  }
};

// Scroll reveal
export const scrollRevealVariants = {
  hidden: { opacity: 0, y: 50 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: "easeOut" }
  }
};
```

---

## Implementation Order

### Phase 1: Foundation (Priority)
1. Create `components/landing/` folder structure
2. Build reusable components (gradient-text, glow-button, section-heading)
3. Implement Navbar with mobile menu
4. Implement Footer

### Phase 2: Core Sections
5. Hero Section (most important - first impression)
6. Features Grid
7. Pricing Section (use existing billing/plans.ts)

### Phase 3: Supporting Sections
8. Trust Bar
9. How It Works
10. Security Deep Dive
11. Testimonials
12. CTA Section

### Phase 4: Polish
13. Add scroll-triggered animations (Intersection Observer)
14. Add micro-interactions (hover, focus states)
15. Mobile responsive testing
16. Performance optimization (lazy load images)
17. SEO meta tags

---

## SEO Metadata

Update `app/page.tsx` or create `app/(marketing)/layout.tsx`:

```typescript
export const metadata: Metadata = {
  title: "KeyVault - Zero-Knowledge API Key Management",
  description: "Secure your API keys with client-side encryption. Built for teams who take security seriously. Try free.",
  keywords: ["API key management", "secrets management", "zero knowledge", "encryption", "developer tools"],
  openGraph: {
    title: "KeyVault - Zero-Knowledge API Key Management",
    description: "Client-side encryption. Team collaboration. Audit logs.",
    type: "website",
    url: "https://keyvault.sh",
    images: ["/og-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "KeyVault - Zero-Knowledge API Key Management",
    description: "Client-side encryption. Team collaboration. Audit logs.",
  },
};
```

---

## Performance Considerations

1. **Lazy load sections** below the fold
2. **Optimize images** with next/image
3. **Code split** landing components (dynamic imports)
4. **Preload fonts** for Cormorant Garamond
5. **Minimize motion** for prefers-reduced-motion

---

## Testing Checklist

- [ ] `bun run build` passes
- [ ] `bun run lint` passes
- [ ] Mobile responsive (320px, 768px, 1024px, 1440px)
- [ ] Dark/light theme works
- [ ] All links work
- [ ] Animations smooth (60fps)
- [ ] Lighthouse score > 90
- [ ] Keyboard navigation works
- [ ] Screen reader friendly

---

## Dependencies to Add

```bash
# Already have framer-motion, no new dependencies needed
# Just need these shadcn components:
bunx --bun shadcn@latest add navigation-menu
bunx --bun shadcn@latest add carousel
```

---

## Summary

This plan creates a premium SaaS landing page that:
- Matches the dark, sophisticated aesthetic of reference designs
- Uses existing design system (fonts, colors, components)
- Showcases zero-knowledge security as the key differentiator
- Drives conversions with clear pricing and CTAs
- Includes rich micro-interactions for engagement
- Maintains performance and accessibility standards
