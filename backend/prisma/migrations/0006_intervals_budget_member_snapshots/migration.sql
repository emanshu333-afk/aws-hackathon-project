-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "interval" VARCHAR(10) NOT NULL DEFAULT 'monthly';

-- AlterTable
ALTER TABLE "PaymentOrder" ADD COLUMN     "interval" VARCHAR(10) NOT NULL DEFAULT 'monthly';

-- CreateTable
CREATE TABLE "ProviderBudget" (
    "key" VARCHAR(40) NOT NULL,
    "used" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProviderBudget_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "MemberEligibilitySnapshot" (
    "memberId" UUID NOT NULL,
    "schemeId" VARCHAR(60) NOT NULL,
    "status" VARCHAR(30) NOT NULL,
    "ruleVersionId" UUID,
    "evaluatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MemberEligibilitySnapshot_pkey" PRIMARY KEY ("memberId","schemeId")
);

-- AddForeignKey
ALTER TABLE "MemberEligibilitySnapshot" ADD CONSTRAINT "MemberEligibilitySnapshot_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "HouseholdMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

