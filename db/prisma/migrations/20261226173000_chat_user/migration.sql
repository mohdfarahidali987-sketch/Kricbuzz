-- DropIndex
DROP INDEX "ChatMessage_matchId_idx";

-- AlterTable
ALTER TABLE "ChatMessage" ADD COLUMN "userId" TEXT;

-- CreateIndex
CREATE INDEX "ChatMessage_matchId_createdAt_idx" ON "ChatMessage"("matchId", "createdAt");

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
