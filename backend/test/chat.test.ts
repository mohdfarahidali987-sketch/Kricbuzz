import { expect, test } from "@jest/globals";
import express from "express";
import { createServer } from "node:http";
import { createRoutes } from "../src/routes/index.js";
import { createChatRateLimiter } from "../src/services/chat-rate-limiter.js";
import { ChatError } from "../src/services/chat.service.js";

test("chat rate limiter allows 5 messages per 10 seconds and resets after window", () => {
  let now = 10_000;
  const limiter = createChatRateLimiter({ maxMessages: 5, windowMs: 10_000, now: () => now });

  for (let i = 0; i < 5; i++) {
    expect(limiter.check("fan-1").allowed).toBe(true);
  }
  const blocked = limiter.check("fan-1");
  expect(blocked.allowed).toBe(false);
  expect(blocked.retryAfterMs).toBe(10_000);

  // Different user is unaffected
  expect(limiter.check("fan-2").allowed).toBe(true);

  // Advances past 10s window
  now += 10_001;
  expect(limiter.check("fan-1").allowed).toBe(true);
});

test("chat routes enforce auth, 422 moderation, 429 rate limit, 404 match, and broadcast", async () => {
  const history: Array<{ id: string; matchId: string; userId: string; userName: string; text: string }> = [];
  const broadcasted: unknown[] = [];
  const limiter = createChatRateLimiter({ maxMessages: 5, windowMs: 10_000 });

  const app = express();
  app.use(express.json());
  app.use(createRoutes({
    chat: {
      async list(matchId) {
        if (matchId === "missing") throw new ChatError(404, "Match not found");
        return { messages: history.filter((m) => m.matchId === matchId) };
      },
      async send(matchId, { userId, text }) {
        if (matchId === "missing") throw new ChatError(404, "Match not found");
        if (!limiter.check(userId).allowed) {
          throw new ChatError(429, "Rate limit exceeded: max 5 messages per 10 seconds", 10);
        }
        if (text.toLowerCase().includes("abuse")) {
          throw new ChatError(422, "Message blocked by moderation.");
        }
        const message = {
          id: `msg-${history.length + 1}`,
          matchId,
          userId,
          userName: "Fan",
          text,
        };
        history.push(message);
        return { message };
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
    onChatMessage: (_matchId, message) => broadcasted.push(message),
  }));

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a TCP address");
  try {
    const post = (id: string, body: object, token?: string) => fetch(
      `http://127.0.0.1:${address.port}/api/matches/${id}/chat`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      },
    );

    expect((await post("demo", { text: "Great shot!" })).status).toBe(401);
    expect((await post("missing", { text: "Hello" }, "fan-1")).status).toBe(404);
    expect((await post("demo", { text: "   " }, "fan-1")).status).toBe(400);

    const moderated = await post("demo", { text: "some abuse here" }, "fan-1");
    expect(moderated.status).toBe(422);

    // 422 still counts toward the 5-message rate limit? Yes, limiter ran before moderation (1/5 used).
    for (let i = 0; i < 4; i++) {
      const ok = await post("demo", { text: `Go India ${i}` }, "fan-1");
      expect(ok.status).toBe(201);
    }
    const rateLimited = await post("demo", { text: "One too many" }, "fan-1");
    expect(rateLimited.status).toBe(429);
    expect(rateLimited.headers.get("retry-after")).toBe("10");

    expect(broadcasted).toHaveLength(4);

    const listRes = await fetch(`http://127.0.0.1:${address.port}/api/matches/demo/chat`);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { messages: unknown[] };
    expect(listBody.messages).toHaveLength(4);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
