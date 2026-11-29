-- AlterTable
ALTER TABLE "Scheme" ADD COLUMN     "applicationLinkCheck" JSONB;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "meta" JSONB,
ADD COLUMN     "sourceUrl" VARCHAR(2048);

-- AlterTable
ALTER TABLE "UsageCounter" ADD COLUMN     "usedUnits" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "CatalogScheme" (
    "id" VARCHAR(80) NOT NULL,
    "dedupeKey" VARCHAR(200) NOT NULL,
    "name" VARCHAR(300) NOT NULL,
    "ministry" VARCHAR(300),
    "level" "SchemeLevel" NOT NULL DEFAULT 'CENTRAL',
    "state" VARCHAR(2),
    "categories" TEXT[],
    "description" TEXT,
    "source" VARCHAR(40) NOT NULL,
    "sourceDatasetId" VARCHAR(120) NOT NULL,
    "sourceTitle" VARCHAR(300) NOT NULL,
    "sourceOrg" VARCHAR(300),
    "sourceUrl" VARCHAR(2048) NOT NULL,
    "applicationUrl" VARCHAR(2048),
    "applicationMode" VARCHAR(30) NOT NULL DEFAULT 'UNKNOWN',
    "sourcePublishedAt" TIMESTAMPTZ(3),
    "registers" JSONB NOT NULL DEFAULT '[]',
    "linkedSchemeId" VARCHAR(60),
    "status" VARCHAR(30) NOT NULL DEFAULT 'LISTED',
    "contentHash" CHAR(64) NOT NULL,
    "firstSeenRunId" UUID,
    "firstSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL,
    "lastChangedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CatalogScheme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatalogSyncRun" (
    "id" UUID NOT NULL,
    "trigger" VARCHAR(20) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "stats" JSONB NOT NULL DEFAULT '{}',
    "error" VARCHAR(300),
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMPTZ(3),

    CONSTRAINT "CatalogSyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CatalogScheme_dedupeKey_key" ON "CatalogScheme"("dedupeKey");

-- CreateIndex
CREATE INDEX "CatalogScheme_level_state_idx" ON "CatalogScheme"("level", "state");

-- CreateIndex
CREATE INDEX "CatalogScheme_firstSeenAt_idx" ON "CatalogScheme"("firstSeenAt");

-- CreateIndex
CREATE INDEX "CatalogScheme_status_idx" ON "CatalogScheme"("status");

-- CreateIndex
CREATE INDEX "CatalogSyncRun_status_startedAt_idx" ON "CatalogSyncRun"("status", "startedAt");


-- Backfill: every historical charged request cost exactly one credit (= 2 half-credit units).
UPDATE "UsageCounter" SET "usedUnits" = "used" * 2 WHERE "usedUnits" = 0 AND "used" > 0;
