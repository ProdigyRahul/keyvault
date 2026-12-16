/**
 * Demo rows for the landing hero.
 *
 * The values are made up, but the ciphertext is real: each value was encrypted
 * with AES-256-GCM under a throwaway key, in the format lib/secrets/crypto.ts
 * writes to the `Secret` table.
 */
export interface DemoSecret {
  key: string;
  value: string;
  encryptedValue: string;
  iv: string;
  updated: string;
}

/** The editable first row. It starts half typed and the hero finishes it. */
export const DEMO_START: DemoSecret = {
  key: "DEMO_SECRET",
  value: "correct horse",
  encryptedValue: "5Fs2L7Y7H0BeWzCLC38ts7OpyruEGq6R/tG8AMs=",
  iv: "5prR2rSQuz/MuMGI",
  updated: "just now",
};

export const DEMO_TYPED_SUFFIX = " battery staple";

export const DEMO_SECRETS: DemoSecret[] = [
  {
    key: "DATABASE_URL",
    value: "postgres://api:hunter2@db.internal:5432/payments",
    encryptedValue:
      "ScMjcMUw2Qz/O8Fn623los9+NKa8y1BqmTq7rItTyno0iHMjrxZlQAHFKZXcJdyGdzy2kBxDzT9n79SoRPfzGw==",
    iv: "6OGme96EMYh0+Ycx",
    updated: "2 hours ago",
  },
  {
    key: "STRIPE_SECRET_KEY",
    value: "sk_live_not-a-real-key",
    encryptedValue: "gpv7UOt2XFmhC6lM7ll1rDYRZOPOAhGxLYOhuWVf/zpX7tHdoJ8=",
    iv: "AZKIDJaXR5p5teWb",
    updated: "yesterday",
  },
  {
    key: "JWT_SIGNING_KEY",
    value: "rotate-me-every-quarter",
    encryptedValue: "jdRYMmAMSm9/XtVAF1ozwn0n0ggW0jCFVQA9EwBJzF0zArifTWh8",
    iv: "CKueYMhTMskjwz0k",
    updated: "3 days ago",
  },
  {
    key: "REDIS_URL",
    value: "redis://default:swordfish@cache.internal:6379",
    encryptedValue:
      "D6xxF4inSL+tx+dFPDbDgkbYRajDD8fR4nM1pgZ4GjBs/Vp6FpIABQ9hVAubDhz8mz8Z2fm6d0bUadYbyA==",
    iv: "1RJGSVaO9CMoH19z",
    updated: "3 days ago",
  },
  {
    key: "SMTP_PASSWORD",
    value: "please-stop-slacking-this",
    encryptedValue: "xZx7fiHegyKZjhScR+ATKgVnzXSATIJG4XVs+r3a1xVKgc3NuvdnzgU=",
    iv: "WowZpCZdPWT1hrA/",
    updated: "last week",
  },
  {
    key: "WEBHOOK_SECRET",
    value: "whsec_example-only",
    encryptedValue: "+6xusyY2pzq1fyu9D+8lr5UQAimPZh53HNoY6DVvh4xi0w==",
    iv: "vhNs1WZquZ4/sq/j",
    updated: "last week",
  },
  {
    key: "S3_SECRET_KEY",
    value: "bucket-full-of-cat-photos",
    encryptedValue: "JoDFzCIBvpxKsT5i5eU6Twgp5Fb9B8/Jq9F7sfRKk98QfICLCx8p8og=",
    iv: "jTeUYxKFkOc9nZpO",
    updated: "2 weeks ago",
  },
  {
    key: "SENTRY_AUTH_TOKEN",
    value: "it-was-in-the-readme",
    encryptedValue: "/MJFFERaUaFsvJufM1nuAj1BCcJ0D0+HozYqalaTBkNJcZoa",
    iv: "aoN7o5Q+82k7fbJv",
    updated: "last month",
  },
];

/** Real tables from prisma/schema.prisma, shown in the database half. */
export const DB_TABLES = [
  "User",
  "Organization",
  "Project",
  "Environment",
  "Secret",
  "UserProjectKey",
  "ProjectKeyShare",
  "ApiToken",
  "AuditLog",
];
