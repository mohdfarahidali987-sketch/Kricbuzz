import { Router } from "express";
import type { PredictionService } from "./contracts.js";
import { normalizeBucket, PredictionError } from "../domain/prediction.js";

export function predictionRoutes(service: PredictionService) {
  const router = Router();

  router.post("/matches/:id/predictions", async (req, res) => {
    const { userId, innings, over } = req.body ?? {};
    const bucket = normalizeBucket(req.body?.bucket);
    if (typeof userId !== "string" || !userId.trim() ||
        !Number.isSafeInteger(innings) || innings < 1 ||
        !Number.isSafeInteger(over) || over < 0 || !bucket) {
      res.status(400).json({ error: "Invalid userId, innings, over or bucket" });
      return;
    }

    try {
      const result = await service.create(req.params.id, { userId, innings, over, bucket });
      res.status(201).json(result);
    } catch (error) {
      if (error instanceof PredictionError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      throw error;
    }
  });

  return router;
}
