-- AlterTable
ALTER TABLE "SchemeRuleVersion" ADD COLUMN     "assurance" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "humanVerificationNotes" TEXT,
ADD COLUMN     "humanVerifiedAt" TIMESTAMPTZ(3),
ADD COLUMN     "humanVerifiedById" UUID;

-- AlterTable
ALTER TABLE "SourceSnapshot" ADD COLUMN     "etag" VARCHAR(300),
ADD COLUMN     "lastModified" VARCHAR(100);

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "dedupeKey" VARCHAR(160);

-- CreateTable
CREATE TABLE "EligibilityReceipt" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "schemeId" VARCHAR(60) NOT NULL,
    "ruleVersionId" UUID NOT NULL,
    "referenceDate" DATE NOT NULL,
    "status" VARCHAR(30) NOT NULL,
    "outcomes" JSONB NOT NULL,
    "factsDigest" CHAR(64) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EligibilityReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EligibilityReceipt_userId_createdAt_idx" ON "EligibilityReceipt"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_userId_dedupeKey_key" ON "Notification"("userId", "dedupeKey");

-- AddForeignKey
ALTER TABLE "EligibilityReceipt" ADD CONSTRAINT "EligibilityReceipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

