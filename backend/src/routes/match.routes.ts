import { Router } from "express";
import type { MatchService } from "./contracts.js";

export function matchRoutes(service: MatchService) {
  const router = Router();

  router.get("/matches", async (_req, res) => {
    res.json(await service.list());
  });

  router.get("/matches/:id/balls", async (req, res) => {
    const since = Number(req.query["since"] ?? 0);
    if (!Number.isSafeInteger(since) || since < 0) {
      res.status(400).json({ error: "since must be a non-negative integer" });
      return;
    }
    res.json(await service.balls(req.params.id, since));
  });

  return router;
}
