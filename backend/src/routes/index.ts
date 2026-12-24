import { Router } from "express";
import type { RouteServices } from "./contracts.js";
import { healthRoutes } from "./health.routes.js";
import { matchRoutes } from "./match.routes.js";
import { predictionRoutes } from "./prediction.routes.js";
import { leaderboardRoutes } from "./leaderboard.routes.js";
import { chatRoutes } from "./chat.routes.js";
import { askRoutes } from "./ask.routes.js";
import { authRoutes } from "./auth.routes.js"; 

export function createRoutes(services: Partial<RouteServices> = {}) {
  const router = Router();
  router.use(healthRoutes);
  if (services.auth) router.use("/auth", authRoutes(services.auth));
  if (services.matches) router.use(matchRoutes(services.matches));
  if (services.predictions) router.use(predictionRoutes(services.predictions));
  if (services.leaderboard) router.use(leaderboardRoutes(services.leaderboard));
  if (services.chat) router.use(chatRoutes(services.chat));
  if (services.ask) router.use(askRoutes(services.ask));
  const api = Router();
  api.use("/api", router);
  return api;
}
