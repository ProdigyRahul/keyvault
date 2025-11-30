/*
  Warnings:

  - The values [PRO_TRIAL] on the enum `PlanType` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `trialStartedAt` on the `User` table. All the data in the column will be lost.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "PlanType_new" AS ENUM ('FREE', 'PRO', 'TEAM', 'TEAM_PLUS', 'ENTERPRISE');
ALTER TABLE "public"."User" ALTER COLUMN "currentPlan" DROP DEFAULT;
ALTER TABLE "User" ALTER COLUMN "currentPlan" TYPE "PlanType_new" USING ("currentPlan"::text::"PlanType_new");
ALTER TYPE "PlanType" RENAME TO "PlanType_old";
ALTER TYPE "PlanType_new" RENAME TO "PlanType";
DROP TYPE "public"."PlanType_old";
ALTER TABLE "User" ALTER COLUMN "currentPlan" SET DEFAULT 'FREE';
COMMIT;

-- AlterTable
ALTER TABLE "User" DROP COLUMN "trialStartedAt",
ADD COLUMN     "hasHadTrial" BOOLEAN NOT NULL DEFAULT false;
