import type { PredictionService } from "../routes/contracts.js";

type Prediction = {
  id: number;
  matchId: string;
  innings: number;
  over: number;
  bucket: "0–5" | "6–10" | "11+";
};

const predictions: Prediction[] = [];

export const predictionService: PredictionService = {
  create(matchId, input) {
    const prediction = {
      id: predictions.length + 1,
      matchId,
      ...input
    };

    predictions.push(prediction);

    return { prediction };
  }
};