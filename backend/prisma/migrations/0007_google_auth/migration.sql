-- Additive migration: optional Google subject identifier for OAuth sign-in
ALTER TABLE "User" ADD COLUMN "googleSub" VARCHAR(255);
CREATE UNIQUE INDEX "User_googleSub_key" ON "User"("googleSub");
