import { Router } from "express";
import type { PredictionService } from "./contracts.js";

export function predictionRoutes(service: PredictionService) {
  const router = Router();

  router.post("/matches/:id/predictions", async (req, res) => {
    const { innings, over, bucket } = req.body ?? {};
    if (!Number.isInteger(innings) || innings < 1 ||
        !Number.isInteger(over) || over < 0 ||
        !["0–5", "6–10", "11+"].includes(bucket)) {
      res.status(400).json({ error: "Invalid prediction" });
      return;
    }
    res.status(201).json(await service.create(req.params.id, { innings, over, bucket }));
  });

  return router;
}
