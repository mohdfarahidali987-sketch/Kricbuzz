import "./lib/env.js";
import express from "express";
import type { ErrorRequestHandler } from "express";
import { createRoutes } from "./routes/index.js";
import { routeServices, ServiceUnavailableError } from "./services/unavailable.js";
import { startBallSimulator } from "./services/simulator.service.js";
import { prisma } from "./lib/prisma.js";
import { attachBallWebSocket } from "./realtime/ball-websocket.js";

const app = express();
const port = Number(process.env["PORT"] ?? 3000);

app.use(express.json());
app.use(createRoutes(routeServices));

const handleServiceError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (error instanceof ServiceUnavailableError) {
    res.status(501).json({ error: error.message });
    return;
  }
  next(error);
};
app.use(handleServiceError);

let stopSimulator: (() => Promise<void>) | undefined;
const server = app.listen(port, () => {
  console.log(`Krikbuzz backend running on http://localhost:${port}`);
  stopSimulator = startBallSimulator((ball) => stopWebSocket.publish(ball.matchId, ball));
});
const stopWebSocket = attachBallWebSocket(server);

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  await stopSimulator?.();
  await stopWebSocket();
  server.close(async () => {
    await prisma.$disconnect();
  });
}

process.once("SIGINT", () => { void shutdown(); });
process.once("SIGTERM", () => { void shutdown(); });
