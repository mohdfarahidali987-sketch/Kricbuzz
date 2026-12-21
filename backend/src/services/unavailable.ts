import type { RouteServices } from "../routes/contracts.js";

export class ServiceUnavailableError extends Error {
  constructor() {
    super("This feature's service has not been implemented yet.");
  }
}

function pendingService(): never {
  throw new ServiceUnavailableError();
}

export const routeServices: RouteServices = {
  matches: { list: pendingService, balls: pendingService },
  predictions: { create: pendingService },
  leaderboard: { get: pendingService },
  chat: { send: pendingService },
  ask: { ask: pendingService },
};
