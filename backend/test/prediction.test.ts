import { test, expect } from "@jest/globals";
import express from "express";
import { createServer } from "node:http";
import { normalizeBucket, PredictionError, scorePrediction } from "../src/domain/prediction.js";
import { createRoutes } from "../src/routes/index.js";

test("normalizes supported buckets", () => {
  expect(normalizeBucket("0–5")).toBe("0-5");
  expect(normalizeBucket("6-10")).toBe("6-10");
  expect(normalizeBucket("11+")).toBe("11+");
  expect(normalizeBucket("unknown")).toBeNull();
});

test("scores exact and adjacent buckets at the boundaries", () => {
  expect(scorePrediction("0-5", 0)).toBe(10);
  expect(scorePrediction("0-5", 5)).toBe(10);
  expect(scorePrediction("6-10", 6)).toBe(10);
  expect(scorePrediction("6-10", 10)).toBe(10);
  expect(scorePrediction("11+", 11)).toBe(10);
  expect(scorePrediction("11+", 8)).toBe(3);
  expect(scorePrediction("0-5", 8)).toBe(3);
  expect(scorePrediction("0-5", 11)).toBe(0);
  expect(scorePrediction("11+", 5)).toBe(0);
});

test("rejects invalid actual runs", () => {
  for (const runs of [-1, 1.5, NaN]) {
    expect(() => scorePrediction("0-5", runs)).toThrow(PredictionError);
  }
});

test("prediction routes derive userId from auth token and list user predictions", async () => {
  const stored: Array<{ matchId: string; userId: string; innings: number; over: number; bucket: string }> = [];
  const app = express();
  app.use(express.json());
  app.use(createRoutes({
    predictions: {
      async create(matchId, input) {
        if (input.over === 0) throw new PredictionError(409, "Predictions are locked for this over");
        if (stored.some((p) => p.matchId === matchId && p.userId === input.userId && p.innings === input.innings && p.over === input.over)) {
          throw new PredictionError(409, "Prediction already exists for this over");
        }
        const prediction = { matchId, ...input };
        stored.push(prediction);
        return { prediction };
      },
      async list(matchId, userId) {
        return { predictions: stored.filter((p) => p.matchId === matchId && p.userId === userId) };
      },
    },
  }, {
    authenticate(req, res, next) {
      const auth = req.headers.authorization;
      if (!auth?.startsWith("Bearer ")) {
        res.status(401).json({ error: "Authentication required" });
        return;
      }
      res.locals.userId = auth.slice(7);
      next();
    },
  }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a TCP address");
  try {
    const base = `http://127.0.0.1:${address.port}/api/matches/demo/predictions`;
    const post = (body: object, token?: string) => fetch(base, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });

    expect((await post({ innings: 1, over: 1, bucket: "6-10" })).status).toBe(401);
    expect((await post({ innings: 1, over: 1, bucket: "invalid" }, "fan-1")).status).toBe(400);
    expect((await post({ innings: 1, over: 0, bucket: "6-10" }, "fan-1")).status).toBe(409);

    const created = await post({ innings: 1, over: 1, bucket: "6-10" }, "fan-1");
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual({
      prediction: { matchId: "demo", userId: "fan-1", innings: 1, over: 1, bucket: "6-10" },
    });

    expect((await post({ innings: 1, over: 1, bucket: "11+" }, "fan-1")).status).toBe(409);

    const mine = await fetch(base, { headers: { Authorization: "Bearer fan-1" } });
    expect(mine.status).toBe(200);
    expect(await mine.json()).toEqual({
      predictions: [{ matchId: "demo", userId: "fan-1", innings: 1, over: 1, bucket: "6-10" }],
    });

    const other = await fetch(base, { headers: { Authorization: "Bearer fan-2" } });
    expect(await other.json()).toEqual({ predictions: [] });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
