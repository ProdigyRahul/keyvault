import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { QueryProvider } from "@/lib/providers/query-provider";
import { Toaster } from "@/components/ui/sonner";
import { Analytics } from "@vercel/analytics/next";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://keyvault.space"),

  title: {
    default: "KeyVault - Zero-Knowledge API Key Management",
    template: "%s | KeyVault",
  },

  description:
    "KeyVault by Rahul Mistry - Zero-knowledge secrets management platform. Secure your API keys with client-side encryption. Built for developers and teams who take security seriously.",

  keywords: [
    "KeyVault",
    "Keyvault",
    "Keyvault rahul mistry",
    "Keyvault api",
    "api vault",
    "API key management",
    "secrets management",
    "zero knowledge encryption",
    "zero knowledge secrets management",
    "client-side encryption",
    "developer tools",
    "team collaboration",
    "security",
    "environment variables",
    "secure secrets storage",
    "encrypted vault",
    "API secrets",
    "secrets manager",
  ],

  authors: [
    {
      name: "Rahul Mistry",
      url: "https://github.com/prodigyrahul",
    },
  ],
  creator: "Rahul Mistry",
  publisher: "KeyVault",

  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },

  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://keyvault.space",
    siteName: "KeyVault",
    title: "KeyVault - Zero-Knowledge API Key Management",
    description:
      "Secure your API keys with client-side encryption. Zero-knowledge architecture means we literally cannot see your secrets. Built for developers and teams who take security seriously.",
    images: [
      {
        url: "/og.png",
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
    images: ["/og.png"],
  },

  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon-16x16.png", type: "image/png", sizes: "16x16" },
      { url: "/keyvault.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: "/favicon.ico",
  },

  manifest: "/site.webmanifest",

  applicationName: "KeyVault",
  referrer: "origin-when-cross-origin",
  category: "technology",

  alternates: {
    canonical: "https://keyvault.space",
  },

  other: {
    "msapplication-TileColor": "#000000",
    "apple-mobile-web-app-capable": "yes",
    "apple-mobile-web-app-status-bar-style": "black-translucent",
    "apple-mobile-web-app-title": "KeyVault",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  colorScheme: "dark light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <QueryProvider>
            {children}
            <Toaster />
          </QueryProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
