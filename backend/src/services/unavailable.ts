import type { RouteServices } from "../routes/contracts.js";
import { matchService } from "./match.service.js";
 
export class ServiceUnavailableError extends Error {
  constructor() {
    super("This feature's service has not been implemented yet.");
  }
}

function pendingService(): never {
  throw new ServiceUnavailableError();
}

export const routeServices: RouteServices = {
 matches: matchService,
  predictions: { create: pendingService },
  leaderboard: { get: pendingService },
  chat: { send: pendingService },
  ask: { ask: pendingService },
};
