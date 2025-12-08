-- CreateEnum
CREATE TYPE "TokenPermission" AS ENUM ('READ', 'WRITE', 'ADMIN');

-- CreateEnum
CREATE TYPE "TokenScopeType" AS ENUM ('ALL', 'ORGANIZATION', 'PROJECT', 'ENVIRONMENT');

-- CreateEnum
CREATE TYPE "TokenSource" AS ENUM ('CLI', 'API', 'INTEGRATION');

-- CreateTable
CREATE TABLE "ApiToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tokenPrefix" VARCHAR(8) NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "permissions" "TokenPermission"[],
    "scopeType" "TokenScopeType" NOT NULL DEFAULT 'PROJECT',
    "scopeId" TEXT,
    "expiresAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "lastUsedIp" VARCHAR(45),
    "lastUsedUserAgent" VARCHAR(500),
    "lastUsedSource" "TokenSource",
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApiToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ApiToken_tokenHash_key" ON "ApiToken"("tokenHash");

-- CreateIndex
CREATE INDEX "ApiToken_userId_idx" ON "ApiToken"("userId");

-- CreateIndex
CREATE INDEX "ApiToken_userId_revokedAt_idx" ON "ApiToken"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "ApiToken_expiresAt_revokedAt_idx" ON "ApiToken"("expiresAt", "revokedAt");

-- CreateIndex
CREATE INDEX "ApiToken_scopeType_scopeId_idx" ON "ApiToken"("scopeType", "scopeId");

-- CreateIndex
CREATE INDEX "ApiToken_lastUsedAt_idx" ON "ApiToken"("lastUsedAt");

-- AddForeignKey
ALTER TABLE "ApiToken" ADD CONSTRAINT "ApiToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
