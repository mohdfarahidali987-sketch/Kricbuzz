import { Router, type RequestHandler } from "express";
import type { Result } from "./contracts.js";
import { SimulationError, simulateMatchOnce } from "../services/simulator.service.js";

export type SimulatedBall = { matchId: string; seq: number };

export type SimulationRouteOptions = {
  simulate?: (matchId: string) => Result<{ ball: unknown }>;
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
      const { ball } = await simulate(id);
      if (onBall && isSimulatedBall(ball)) onBall(ball);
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
