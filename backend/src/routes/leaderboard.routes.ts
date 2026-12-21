import { Router } from "express";
import type { LeaderboardService } from "./contracts.js";

export function leaderboardRoutes(service: LeaderboardService) {
  const router = Router();
  router.get("/matches/:id/leaderboard", async (req, res) => {
    res.json(await service.get(req.params.id));
  });
  return router;
}
