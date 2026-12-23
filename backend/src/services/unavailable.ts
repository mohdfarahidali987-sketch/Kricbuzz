import type { RouteServices } from "../routes/contracts.js";
import { predictionService } from "./prediction.service.js";
import { matchService } from "./match.service.js"
import { chatService } from "./chat.service.js";
 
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
   predictions:predictionService,
  leaderboard: { get: pendingService },
  chat:chatService,
  ask: { ask: pendingService },
};
