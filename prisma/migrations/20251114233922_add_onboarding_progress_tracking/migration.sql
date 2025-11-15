-- AlterTable
ALTER TABLE "User" ADD COLUMN     "apiKeyCount" TEXT,
ADD COLUMN     "interestedIntegrations" TEXT,
ADD COLUMN     "onboardingStep" INTEGER,
ADD COLUMN     "primaryGoal" TEXT,
ADD COLUMN     "teamSizeRange" TEXT,
ADD COLUMN     "userRole" TEXT,
ADD COLUMN     "userType" TEXT;
