-- AlterTable
ALTER TABLE "UserDocument" ADD COLUMN     "mimeType" VARCHAR(60),
ADD COLUMN     "retentionUntil" TIMESTAMPTZ(3),
ADD COLUMN     "sha256" CHAR(64),
ADD COLUMN     "sizeBytes" INTEGER,
ADD COLUMN     "storageKey" VARCHAR(256),
ADD COLUMN     "storageProvider" VARCHAR(20),
ADD COLUMN     "storedAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "DocumentExtraction" ADD COLUMN     "mimeType" VARCHAR(60),
ADD COLUMN     "sha256" CHAR(64),
ADD COLUMN     "sizeBytes" INTEGER,
ADD COLUMN     "storageKey" VARCHAR(256),
ADD COLUMN     "storageProvider" VARCHAR(20);

-- AlterTable
ALTER TABLE "CatalogScheme" ADD COLUMN     "country" VARCHAR(2) NOT NULL DEFAULT 'IN';

-- CreateIndex
CREATE INDEX "CatalogScheme_country_level_state_idx" ON "CatalogScheme"("country", "level", "state");
