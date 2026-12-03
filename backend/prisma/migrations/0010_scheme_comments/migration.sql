-- CreateTable
CREATE TABLE "SchemeComment" (
    "id" UUID NOT NULL,
    "schemeId" VARCHAR(60) NOT NULL,
    "userId" UUID NOT NULL,
    "authorName" VARCHAR(100) NOT NULL,
    "body" VARCHAR(800) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SchemeComment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SchemeComment_schemeId_createdAt_idx" ON "SchemeComment"("schemeId", "createdAt");

-- CreateIndex
CREATE INDEX "SchemeComment_userId_idx" ON "SchemeComment"("userId");

-- AddForeignKey
ALTER TABLE "SchemeComment" ADD CONSTRAINT "SchemeComment_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchemeComment" ADD CONSTRAINT "SchemeComment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

