-- DropColumn: Remove provider from Account table
-- Better Auth v1.3.34 only uses providerId field
ALTER TABLE "Account" DROP COLUMN IF EXISTS "provider";
