-- CreateTable
CREATE TABLE "UserProjectKey" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "wrappedProjectKey" TEXT NOT NULL,
    "wrappedKeyIV" TEXT NOT NULL,
    "kdfSalt" TEXT NOT NULL,
    "kdfAlgorithm" TEXT NOT NULL DEFAULT 'PBKDF2-HMAC-SHA256',
    "kdfIterations" INTEGER NOT NULL DEFAULT 600000,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserProjectKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectKeyShare" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "recipientUserId" TEXT NOT NULL,
    "rsaWrappedProjectKeyB64" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "claimedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectKeyShare_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserProjectKey_userId_idx" ON "UserProjectKey"("userId");

-- CreateIndex
CREATE INDEX "UserProjectKey_projectId_idx" ON "UserProjectKey"("projectId");

-- CreateIndex
CREATE INDEX "UserProjectKey_deletedAt_idx" ON "UserProjectKey"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "UserProjectKey_userId_projectId_key" ON "UserProjectKey"("userId", "projectId");

-- CreateIndex
CREATE INDEX "ProjectKeyShare_projectId_idx" ON "ProjectKeyShare"("projectId");

-- CreateIndex
CREATE INDEX "ProjectKeyShare_recipientUserId_idx" ON "ProjectKeyShare"("recipientUserId");

-- CreateIndex
CREATE INDEX "ProjectKeyShare_createdByUserId_idx" ON "ProjectKeyShare"("createdByUserId");

-- AddForeignKey
ALTER TABLE "UserProjectKey" ADD CONSTRAINT "UserProjectKey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserProjectKey" ADD CONSTRAINT "UserProjectKey_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectKeyShare" ADD CONSTRAINT "ProjectKeyShare_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
