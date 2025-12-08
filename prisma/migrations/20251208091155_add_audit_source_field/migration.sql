-- CreateEnum
CREATE TYPE "AuditSource" AS ENUM ('WEB', 'CLI', 'API', 'SYSTEM');

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "source" "AuditSource";
