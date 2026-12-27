import { Router, type RequestHandler } from "express";
import type { Result } from "./contracts.js";
import { SimulationError, simulateMatchOnce } from "../services/simulator.service.js";

export type SimulatedBall = { matchId: string; seq: number; completedInnings?: number | null };

export type SimulationRouteOptions = {
  simulate?: (matchId: string) => Result<{ ball: unknown; completedInnings?: number | null }>;
  beforeSimulation: RequestHandler | RequestHandler[];
  onBall?: (ball: SimulatedBall) => void;
};

function isSimulatedBall(ball: unknown): ball is SimulatedBall {
  return typeof ball === "object" && ball !== null &&
    "matchId" in ball && typeof ball.matchId === "string" &&
    "seq" in ball && typeof ball.seq === "number";
}

export function simulationRoutes({ simulate = simulateMatchOnce, beforeSimulation, onBall }: SimulationRouteOptions) {
  const router = Router();
  const guards = Array.isArray(beforeSimulation) ? beforeSimulation : [beforeSimulation];

  router.post("/matches/:id/simulate", ...guards, async (req, res) => {
    const id = req.params.id;
    if (typeof id !== "string" || !id.trim()) {
      res.status(400).json({ error: "Match id is required" });
      return;
    }
    try {
      const { ball, completedInnings } = await simulate(id);
      if (onBall && isSimulatedBall(ball)) {
        onBall({
          ...ball,
          ...(completedInnings !== undefined ? { completedInnings } : {}),
        });
      }
      res.status(201).json({ ball });
    } catch (error) {
      if (error instanceof SimulationError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      throw error;
    }
  });

  return router;
}
