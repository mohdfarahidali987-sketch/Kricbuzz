import "./lib/env.js";
import express from "express";
import type { ErrorRequestHandler } from "express";
import { createRoutes } from "./routes/index.js";
import { routeServices, ServiceUnavailableError } from "./services/unavailable.js";
import { AuthError } from "./services/auth.service.js";
import { PredictionError } from "./domain/prediction.js";
import { SimulationError, startBallSimulator } from "./services/simulator.service.js";
import { authenticateToken, requireAdmin } from "./middleware/auth.js";
import { prisma } from "./lib/prisma.js";
import { attachBallWebSocket } from "./realtime/ball-websocket.js";

const app = express();
const port = Number(process.env["PORT"] ?? 3000);

let stopSimulator: (() => Promise<void>) | undefined;
let stopWebSocket: ReturnType<typeof attachBallWebSocket> | undefined;

app.use(express.json());
app.use(createRoutes(routeServices, {
  authenticate: authenticateToken,
  simulation: {
    beforeSimulation: [authenticateToken, requireAdmin],
    onBall: (ball) => stopWebSocket?.publish(ball.matchId, ball),
  },
}));

const handleServiceError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (error instanceof ServiceUnavailableError) {
    res.status(501).json({ error: error.message });
    return;
  }
  if (error instanceof AuthError || error instanceof PredictionError) {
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

const server = app.listen(port, () => {
  console.log(`Krikbuzz backend running on http://localhost:${port}`);
  stopSimulator = startBallSimulator((ball) => stopWebSocket?.publish(ball.matchId, ball));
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
