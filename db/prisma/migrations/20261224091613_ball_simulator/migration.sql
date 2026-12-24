-- AlterEnum
ALTER TYPE "OverStatus" ADD VALUE 'CANCELLED';

-- AlterTable
ALTER TABLE "Match" ADD COLUMN     "currentInnings" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "legalBalls" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "simulatedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Ball" ADD COLUMN     "ballInOver" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "event" TEXT,
ADD COLUMN     "extras" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "innings" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "isLegal" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "over" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "wicket" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Ball_matchId_innings_over_idx" ON "Ball"("matchId", "innings", "over");

