import { Router } from "express";
import type { MatchService } from "./contracts.js";

export function matchRoutes(service: MatchService) {
  const router = Router();

  router.post("/matches", async (req, res) => {
    const { homeTeam, awayTeam, format, venue, status, runs, wickets, overs, runRate } = req.body ?? {};
    if (![homeTeam, awayTeam, format, venue].every(
      (value) => typeof value === "string" && value.trim().length > 0,
    )) {
      res.status(400).json({ error: "homeTeam, awayTeam, format and venue are required" });
      return;
    }
    if ((status !== undefined && (typeof status !== "string" || !status.trim())) ||
        (runs !== undefined && (!Number.isSafeInteger(runs) || runs < 0)) ||
        (wickets !== undefined && (!Number.isSafeInteger(wickets) || wickets < 0 || wickets > 10)) ||
        (overs !== undefined && (typeof overs !== "string" || !/^\d+\.[0-5]$/.test(overs))) ||
        (runRate !== undefined && (typeof runRate !== "number" || !Number.isFinite(runRate) || runRate < 0))) {
      res.status(400).json({ error: "Invalid match score or status" });
      return;
    }
    const result = await service.create({
      homeTeam: homeTeam.trim(), awayTeam: awayTeam.trim(), format: format.trim(), venue: venue.trim(),
      ...(status !== undefined && { status: status.trim() }),
      ...(runs !== undefined && { runs }),
      ...(wickets !== undefined && { wickets }),
      ...(overs !== undefined && { overs }),
      ...(runRate !== undefined && { runRate }),
    });
    res.status(201).json(result);
  });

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

  router.get("/matches/:id/summaries", async (req, res) => {
    if (!service.summaries) {
      res.json({ summaries: [] });
      return;
    }
    res.json(await service.summaries(req.params.id));
  });

  return router;
}
