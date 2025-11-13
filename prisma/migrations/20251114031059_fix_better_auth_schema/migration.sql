-- AlterTable: Account
-- Add new Better Auth fields
ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "accountId" TEXT;
ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "providerId" TEXT;
ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "password" TEXT;
ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "accessTokenExpiresAt" TIMESTAMP(3);
ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "refreshTokenExpiresAt" TIMESTAMP(3);

-- Migrate existing Account data: populate accountId and providerId from existing fields
UPDATE "Account" SET "accountId" = "id" WHERE "accountId" IS NULL;
UPDATE "Account" SET "providerId" = "provider" WHERE "providerId" IS NULL;

-- Rename columns (copy data from old to new, then drop old if they're different)
-- access_token -> accessToken, refresh_token -> refreshToken, id_token -> idToken
ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "accessToken" TEXT;
ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "refreshToken" TEXT;
ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "idToken" TEXT;

UPDATE "Account" SET "accessToken" = "access_token" WHERE "accessToken" IS NULL AND "access_token" IS NOT NULL;
UPDATE "Account" SET "refreshToken" = "refresh_token" WHERE "refreshToken" IS NULL AND "refresh_token" IS NOT NULL;
UPDATE "Account" SET "idToken" = "id_token" WHERE "idToken" IS NULL AND "id_token" IS NOT NULL;

-- Drop old columns
ALTER TABLE "Account" DROP COLUMN IF EXISTS "access_token";
ALTER TABLE "Account" DROP COLUMN IF EXISTS "refresh_token";
ALTER TABLE "Account" DROP COLUMN IF EXISTS "id_token";
ALTER TABLE "Account" DROP COLUMN IF EXISTS "expires_at";
ALTER TABLE "Account" DROP COLUMN IF EXISTS "token_type";
ALTER TABLE "Account" DROP COLUMN IF EXISTS "type";
ALTER TABLE "Account" DROP COLUMN IF EXISTS "providerAccountId";

-- Make accountId and providerId NOT NULL after populating
ALTER TABLE "Account" ALTER COLUMN "accountId" SET NOT NULL;
ALTER TABLE "Account" ALTER COLUMN "providerId" SET NOT NULL;

-- Drop old unique constraint and create new one
ALTER TABLE "Account" DROP CONSTRAINT IF EXISTS "Account_provider_providerAccountId_key";
CREATE UNIQUE INDEX IF NOT EXISTS "Account_accountId_providerId_key" ON "Account"("accountId", "providerId");

-- AlterTable: Session
-- Add timestamps
ALTER TABLE "Session" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Session" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable: Verification
-- Add updatedAt
ALTER TABLE "Verification" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable: User
-- Set default for name column and make it NOT NULL
UPDATE "User" SET "name" = '' WHERE "name" IS NULL;
ALTER TABLE "User" ALTER COLUMN "name" SET DEFAULT '';
ALTER TABLE "User" ALTER COLUMN "name" SET NOT NULL;

-- Update updatedAt to have proper default
ALTER TABLE "User" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;
