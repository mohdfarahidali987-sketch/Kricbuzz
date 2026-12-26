import { Router, type RequestHandler } from "express";
import type { RouteServices } from "./contracts.js";
import { healthRoutes } from "./health.routes.js";
import { matchRoutes } from "./match.routes.js";
import { predictionRoutes } from "./prediction.routes.js";
import { leaderboardRoutes } from "./leaderboard.routes.js";
import { chatRoutes } from "./chat.routes.js";
import { askRoutes } from "./ask.routes.js";
import { authRoutes } from "./auth.routes.js";
import { simulationRoutes, type SimulationRouteOptions } from "./simulation.routes.js";

export type CreateRoutesOptions = {
  authenticate?: RequestHandler;
  simulation?: SimulationRouteOptions;
  onChatMessage?: (matchId: string, message: unknown) => void;
};

export function createRoutes(
  services: Partial<RouteServices> = {},
  options?: SimulationRouteOptions | CreateRoutesOptions,
) {
  const resolved: CreateRoutesOptions = options && "beforeSimulation" in options
    ? { simulation: options }
    : (options ?? {});
  const router = Router();
  router.use(healthRoutes);
  if (services.auth) router.use("/auth", authRoutes(services.auth));
  if (services.matches) router.use(matchRoutes(services.matches));
  if (services.predictions) router.use(predictionRoutes(services.predictions, resolved.authenticate));
  if (services.leaderboard) router.use(leaderboardRoutes(services.leaderboard));
  if (services.chat) {
    router.use(chatRoutes(services.chat, {
      ...(resolved.authenticate ? { authenticate: resolved.authenticate } : {}),
      ...(resolved.onChatMessage ? { onMessage: resolved.onChatMessage } : {}),
    }));
  }
  if (services.ask) router.use(askRoutes(services.ask));
  if (resolved.simulation) router.use(simulationRoutes(resolved.simulation));
  const api = Router();
  api.use("/api", router);
  return api;
}
