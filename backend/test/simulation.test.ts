import { expect, test } from "@jest/globals";
import express from "express";
import { createServer } from "node:http";
import { createRoutes } from "../src/routes/index.js";
import { createRequireAdmin } from "../src/middleware/auth.js";
import { SimulationError } from "../src/services/simulator.service.js";
import type { UserRole } from "../src/routes/contracts.js";

test("simulation route returns the generated ball, calls onBall, and enforces admin access", async () => {
  const published: Array<{ matchId: string; seq: number }> = [];
  const roles = new Map<string, UserRole>([
    ["fan-1", "fan"],
    ["admin-1", "admin"],
  ]);
  const app = express();
  app.use(createRoutes({}, {
    simulation: {
      beforeSimulation: [
        (req, res, next) => {
          const auth = req.headers.authorization;
          if (!auth?.startsWith("Bearer ")) {
            res.status(401).json({ error: "Authentication required" });
            return;
          }
          res.locals.userId = auth.slice(7);
          next();
        },
        createRequireAdmin(async (userId) => roles.get(userId) ?? null),
      ],
      onBall: (ball) => published.push(ball),
      simulate: async (id) => {
        if (id === "missing") throw new SimulationError(404, "Match not found");
        if (id === "scheduled") throw new SimulationError(409, "Match is not live");
        return { ball: { matchId: id, seq: 1, runs: 4 } };
      },
    },
  }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a TCP address");
  try {
    const post = (id: string, token?: string) => fetch(
      `http://127.0.0.1:${address.port}/api/matches/${id}/simulate`,
      {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );
    expect((await post("demo")).status).toBe(401);
    expect((await post("demo", "unknown-user")).status).toBe(401);
    expect((await post("demo", "fan-1")).status).toBe(403);
    const success = await post("demo", "admin-1");
    expect(success.status).toBe(201);
    expect(await success.json()).toEqual({ ball: { matchId: "demo", seq: 1, runs: 4 } });
    expect(published).toEqual([{ matchId: "demo", seq: 1, runs: 4 }]);
    expect((await post("missing", "admin-1")).status).toBe(404);
    expect((await post("scheduled", "admin-1")).status).toBe(409);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
