import { Metadata } from "next";
import {
  Navbar,
  HeroSection,
  TrustBar,
  FeaturesSection,
  SecuritySection,
  PricingSection,
  TestimonialsSection,
  FounderSection,
  CTASection,
  Footer,
  ScrollToTop,
} from "@/components/landing";

export const metadata: Metadata = {
  title: "KeyVault - Zero-Knowledge API Key Management",
  description:
    "Secure your API keys with client-side encryption. Built for teams who take security seriously. Zero-knowledge architecture means we literally cannot see your secrets.",
  keywords: [
    "API key management",
    "secrets management",
    "zero knowledge encryption",
    "developer tools",
    "team collaboration",
    "security",
  ],
  openGraph: {
    title: "KeyVault - Zero-Knowledge API Key Management",
    description:
      "Client-side encryption. Team collaboration. Audit logs. Built for developers who take security seriously.",
    type: "website",
    url: "https://keyvault.sh",
    siteName: "KeyVault",
  },
  twitter: {
    card: "summary_large_image",
    title: "KeyVault - Zero-Knowledge API Key Management",
    description:
      "Client-side encryption. Team collaboration. Audit logs. Built for developers who take security seriously.",
  },
};

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main>
        <HeroSection />
        <TrustBar />
        <FeaturesSection />
        <SecuritySection />
        <PricingSection />
        <TestimonialsSection />
        <FounderSection />
        <CTASection />
      </main>
      <Footer />
      <ScrollToTop />
    </div>
  );
}
