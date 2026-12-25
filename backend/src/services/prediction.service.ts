import type { PredictionService } from "../routes/contracts.js";
import { prisma } from "../lib/prisma.js";
import { normalizeBucket, PredictionError } from "../domain/prediction.js";
import { lockOver } from "./over.service.js";

export const predictionService: PredictionService = {
  async create(matchId, input) {
    const { userId, innings, over } = input;
    const bucket = normalizeBucket(input.bucket);
    if (typeof userId !== "string" || !userId.trim() || !bucket) {
      throw new PredictionError(400, "Valid userId and bucket are required");
    }
    const key = { matchId, innings, over };
    return prisma.$transaction(async (tx) => {
      const state = await lockOver(tx, key);
      if (state.status !== "OPEN") throw new PredictionError(409, "Predictions are locked for this over");
      const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
      if (!user) throw new PredictionError(404, "User not found");
      const existing = await tx.prediction.findFirst({ where: { ...key, userId } });
      if (existing) throw new PredictionError(409, "Prediction already exists for this over");
      const prediction = await tx.prediction.create({ data: { ...key, userId, bucket } });
      return { prediction };
    });
  },

  async list(matchId, userId) {
    const predictions = await prisma.prediction.findMany({
      where: { matchId, userId },
      orderBy: [{ innings: "asc" }, { over: "asc" }],
    });
    return { predictions };
  },
};
