import { Router, type RequestHandler } from "express";
import type { PredictionService } from "./contracts.js";
import { normalizeBucket, PredictionError } from "../domain/prediction.js";

export function predictionRoutes(
  service: PredictionService,
  authenticate?: RequestHandler,
) {
  const router = Router();
  const guards: RequestHandler[] = authenticate ? [authenticate] : [];

  router.get("/matches/:id/predictions", ...guards, async (req, res) => {
    const userId = res.locals.userId;
    if (typeof userId !== "string" || !userId.trim()) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (!service.list) {
      res.status(501).json({ error: "Listing predictions is not available" });
      return;
    }
    res.json(await service.list(String(req.params.id), userId));
  });

  router.post("/matches/:id/predictions", ...guards, async (req, res) => {
    const userId = res.locals.userId;
    if (typeof userId !== "string" || !userId.trim()) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const { innings, over } = req.body ?? {};
    const bucket = normalizeBucket(req.body?.bucket);
    if (!Number.isSafeInteger(innings) || innings < 1 ||
        !Number.isSafeInteger(over) || over < 0 || !bucket) {
      res.status(400).json({ error: "Invalid innings, over or bucket" });
      return;
    }

    try {
      const result = await service.create(String(req.params.id), { userId, innings, over, bucket });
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
