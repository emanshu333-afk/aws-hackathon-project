-- AlterTable
ALTER TABLE "User" ADD COLUMN     "googleSubject" VARCHAR(255);

-- CreateIndex
CREATE UNIQUE INDEX "User_googleSubject_key" ON "User"("googleSubject");
