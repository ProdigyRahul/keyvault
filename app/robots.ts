import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = "https://keyvault.space";

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/og.png", "/logo.png", "/keyvault.svg"],
        disallow: [
          // Auth routes
          "/sign-in",
          "/sign-up",
          "/email-code",
          "/forgot-password",
          "/reset-password",
          "/verify-email",
          "/verify-invite",
          "/verify-invite/*",

          // Dashboard routes
          "/dashboard",
          "/dashboard/*",

          // Onboarding routes
          "/onboarding",
          "/onboarding/*",

          // Vault routes
          "/unlock",
          "/recover-account",

          // API routes
          "/api",
          "/api/*",

          // Sentry monitoring
          "/monitoring",

          // Next.js internals
          "/_next",
          "/_next/*",
        ],
      },
      // Block AI training bots
      {
        userAgent: "GPTBot",
        disallow: ["/"],
      },
      {
        userAgent: "CCBot",
        disallow: ["/"],
      },
      {
        userAgent: "Google-Extended",
        disallow: ["/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
