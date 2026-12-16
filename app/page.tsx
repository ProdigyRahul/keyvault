import { Metadata } from "next";
import { Special_Gothic } from "next/font/google";
import {
  Navbar,
  HeroSection,
  FeaturesSection,
  SecuritySection,
  PricingSection,
  TestimonialsSection,
  FounderSection,
  CTASection,
  Footer,
} from "@/components/landing";

// Headlines on the marketing page only, so the app never downloads it.
const specialGothic = Special_Gothic({
  variable: "--font-special-gothic",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "KeyVault - Zero-Knowledge API Key Management by Rahul Mistry",
  description:
    "KeyVault is a zero-knowledge secrets management platform by Rahul Mistry. Secure your API keys with client-side encryption. Your secrets are encrypted before they ever leave your browser. Built for developers and teams who take security seriously.",
  keywords: [
    "KeyVault",
    "Keyvault",
    "Keyvault rahul mistry",
    "Keyvault api",
    "api vault",
    "zero knowledge secrets management",
    "API key management",
    "secrets manager",
    "zero knowledge encryption",
    "client-side encryption",
    "developer tools",
    "team collaboration",
    "secure API keys",
    "environment variables manager",
    "encrypted secrets",
    "vault for developers",
    "API secrets",
    "secrets storage",
  ],
  openGraph: {
    title: "KeyVault - Zero-Knowledge API Key Management",
    description:
      "Secure your API keys with client-side encryption. Zero-knowledge architecture means we literally cannot see your secrets. Built for developers and teams who take security seriously.",
    type: "website",
    url: "https://keyvault.space",
    siteName: "KeyVault",
    locale: "en_US",
    images: [
      {
        url: "https://keyvault.space/og.png",
        width: 1200,
        height: 630,
        alt: "KeyVault - Zero-Knowledge Secrets Management Platform",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@_rahulmistry",
    creator: "@_rahulmistry",
    title: "KeyVault - Zero-Knowledge API Key Management",
    description:
      "Secure your API keys with client-side encryption. Zero-knowledge architecture means we literally cannot see your secrets.",
    images: ["https://keyvault.space/og.png"],
  },
  alternates: {
    canonical: "https://keyvault.space",
  },
};

function JsonLd() {
  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "KeyVault",
    url: "https://keyvault.space",
    logo: "https://keyvault.space/logo.png",
    description:
      "Zero-knowledge secrets management platform. Secure your API keys with client-side encryption.",
    founder: {
      "@type": "Person",
      name: "Rahul Mistry",
      url: "https://github.com/prodigyrahul",
      sameAs: [
        "https://github.com/prodigyrahul",
        "https://linkedin.com/in/mistryrahul",
        "https://x.com/_rahulmistry",
      ],
    },
    sameAs: [
      "https://github.com/prodigyrahul",
      "https://x.com/_rahulmistry",
      "https://linkedin.com/in/mistryrahul",
    ],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      url: "https://keyvault.space",
    },
  };

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "KeyVault",
    url: "https://keyvault.space",
    description:
      "Zero-knowledge API key management platform by Rahul Mistry. Secure your secrets with client-side encryption.",
    publisher: {
      "@type": "Organization",
      name: "KeyVault",
      logo: {
        "@type": "ImageObject",
        url: "https://keyvault.space/logo.png",
      },
    },
  };

  const softwareApplicationSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "KeyVault",
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Web",
    description:
      "Zero-knowledge secrets management platform with client-side encryption for API keys and sensitive credentials. Built for developers and teams who take security seriously.",
    url: "https://keyvault.space",
    author: {
      "@type": "Person",
      name: "Rahul Mistry",
      url: "https://github.com/prodigyrahul",
    },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      description: "Free tier available",
    },
    featureList: [
      "Zero-knowledge encryption",
      "Client-side encryption",
      "Team collaboration",
      "Audit logs",
      "Role-based access control",
      "Multi-environment support",
      "API key management",
      "Secrets management",
    ],
    screenshot: "https://keyvault.space/og.png",
  };

  const personSchema = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Rahul Mistry",
    jobTitle: "Founder & Developer",
    worksFor: {
      "@type": "Organization",
      name: "KeyVault",
      url: "https://keyvault.space",
    },
    sameAs: [
      "https://github.com/prodigyrahul",
      "https://linkedin.com/in/mistryrahul",
      "https://x.com/_rahulmistry",
    ],
    url: "https://github.com/prodigyrahul",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(organizationSchema),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(websiteSchema),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(softwareApplicationSchema),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(personSchema),
        }}
      />
    </>
  );
}

export default function LandingPage() {
  return (
    <div className={`${specialGothic.variable} min-h-screen bg-background`}>
      <JsonLd />
      <Navbar />
      <main>
        <HeroSection />
        <FeaturesSection />
        <SecuritySection />
        <PricingSection />
        <TestimonialsSection />
        <FounderSection />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}
