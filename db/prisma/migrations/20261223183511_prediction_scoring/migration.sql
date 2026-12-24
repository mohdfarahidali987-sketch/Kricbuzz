-- CreateEnum
CREATE TYPE "OverStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'COMPLETE');

-- AlterTable
ALTER TABLE "Prediction" ADD COLUMN     "points" INTEGER,
ADD COLUMN     "scoredAt" TIMESTAMP(3),
ADD COLUMN     "userId" TEXT;

-- CreateTable
CREATE TABLE "MatchOver" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "innings" INTEGER NOT NULL,
    "over" INTEGER NOT NULL,
    "status" "OverStatus" NOT NULL DEFAULT 'OPEN',
    "actualRuns" INTEGER,

    CONSTRAINT "MatchOver_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MatchOver_matchId_innings_over_key" ON "MatchOver"("matchId", "innings", "over");

-- CreateIndex
CREATE UNIQUE INDEX "Prediction_matchId_userId_innings_over_key" ON "Prediction"("matchId", "userId", "innings", "over");

-- AddForeignKey
ALTER TABLE "Prediction" ADD CONSTRAINT "Prediction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchOver" ADD CONSTRAINT "MatchOver_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

