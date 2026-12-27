import "./lib/env.js";
import express from "express";
import type { ErrorRequestHandler } from "express";
import { createRoutes } from "./routes/index.js";
import { routeServices, ServiceUnavailableError } from "./services/unavailable.js";
import { AuthError } from "./services/auth.service.js";
import { ChatError } from "./services/chat.service.js";
import { requestBallCommentary, requestInningsSummary } from "./services/ai-client.js";
import { PredictionError } from "./domain/prediction.js";
import { SimulationError, startBallSimulator } from "./services/simulator.service.js";
import { authenticateToken, requireAdmin } from "./middleware/auth.js";
import { createCorsMiddleware } from "./middleware/cors.js";
import { prisma } from "./lib/prisma.js";
import { attachBallWebSocket } from "./realtime/ball-websocket.js";

const app = express();
const port = Number(process.env["PORT"] ?? 3000);

let stopSimulator: (() => Promise<void>) | undefined;
let stopWebSocket: ReturnType<typeof attachBallWebSocket> | undefined;

function onBallCommitted(ball: {
  matchId: string;
  seq: number;
  completedInnings?: number | null;
  [key: string]: unknown;
}) {
  const { completedInnings, ...feedBall } = ball;
  // Fan out immediately without waiting for AI commentary or innings summary.
  stopWebSocket?.publish(ball.matchId, feedBall);
  void requestBallCommentary(ball.matchId, ball.seq).then((commentary) => {
    if (commentary) {
      stopWebSocket?.publishCommentary(ball.matchId, ball.seq, commentary);
    }
  });
  if (typeof completedInnings === "number" && completedInnings >= 1) {
    void requestInningsSummary(ball.matchId, completedInnings).then((summary) => {
      if (summary) {
        stopWebSocket?.publishInningsSummary(ball.matchId, summary);
      }
    });
  }
}

app.use(createCorsMiddleware());
app.use(express.json());
app.use(createRoutes(routeServices, {
  authenticate: authenticateToken,
  onChatMessage: (matchId, message) => stopWebSocket?.publishChat(matchId, message),
  simulation: {
    beforeSimulation: [authenticateToken, requireAdmin],
    onBall: onBallCommitted,
  },
}));

const handleServiceError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (error instanceof ServiceUnavailableError) {
    res.status(501).json({ error: error.message });
    return;
  }
  if (error instanceof AuthError || error instanceof PredictionError || error instanceof ChatError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof SimulationError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  next(error);
};
app.use(handleServiceError);

const instanceId = process.env["INSTANCE_ID"]?.trim() || "single";
const server = app.listen(port, () => {
  console.log(`Krikbuzz backend [${instanceId}] running on http://localhost:${port}`);
  stopSimulator = startBallSimulator(onBallCommitted);
});
stopWebSocket = attachBallWebSocket(server);

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  await stopSimulator?.();
  await stopWebSocket?.();
  server.close(async () => {
    await prisma.$disconnect();
  });
}

process.once("SIGINT", () => { void shutdown(); });
process.once("SIGTERM", () => { void shutdown(); });
