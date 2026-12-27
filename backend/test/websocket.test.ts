import { test, expect } from "@jest/globals";
import { createServer } from "node:http";
import { WebSocket } from "ws";
import { attachBallWebSocket } from "../src/realtime/ball-websocket.js";
import { createBallFeed } from "../src/realtime/ball-feed.js";
import type { MatchPubSub, MatchPubSubEvent } from "../src/realtime/redis-pubsub.js";

async function waitFor(check: () => boolean, timeout = 4000) {
  const deadline = Date.now() + timeout;
  while (!check()) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for WebSocket messages");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

test("a committed ball wakes only the matching feed", async () => {
  const balls = [{ seq: 1 }];
  const received: number[] = [];
  const other: number[] = [];
  const feed = createBallFeed(async (id, since, limit) =>
    (id === "demo" ? balls : []).filter((ball) => ball.seq > since).slice(0, limit),
  { pollMs: 60_000 });
  try {
    feed.subscribe("demo", 1, 1, (ball) => { received.push(ball.seq); return true; }, () => {});
    feed.subscribe("other", 0, 0, (ball) => { other.push(ball.seq); return true; }, () => {});
    balls.push({ seq: 2 });
    feed.publish("demo", balls[1]!);
    await waitFor(() => received.length === 1);
    expect(received).toEqual([2]);
    expect(other).toEqual([]);
  } finally {
    await feed.stop();
  }
});

test("fans out to 50 clients and replays missed balls in order without blocking live clients", async () => {
  const balls = Array.from({ length: 1000 }, (_, i) => ({ seq: i + 1, runs: 1 }));
  let releaseReplay!: () => void;
  const gate = new Promise<void>((resolve) => { releaseReplay = resolve; });
  let replayStarted = false;
  const server = createServer();
  const stop = attachBallWebSocket(server, {
    pollMs: 30,
    matchHead: async (id) => id === "demo" ? balls.at(-1)!.seq : null,
    readBalls: async (id, since, limit) => {
      if (id !== "demo") return [];
      if (since === 998) { replayStarted = true; await gate; }
      return balls.filter((ball) => ball.seq > since).slice(0, limit);
    },
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a TCP address");
  const clients: WebSocket[] = [];
  const received: number[][] = [];

  function connect(since: number) {
    const messages: number[] = [];
    const client = new WebSocket(`ws://127.0.0.1:${address!.port}/ws?matchId=demo&since=${since}`);
    client.on("error", () => {});
    client.on("message", (data) => {
      const message = JSON.parse(data.toString());
      expect(message.type).toBe("ball");
      messages.push(message.seq);
    });
    clients.push(client);
    return messages;
  }

  try {
    for (let i = 0; i < 50; i++) received.push(connect(1000));
    // Wait until all clients have completed the WebSocket handshake.
    await waitFor(() => clients.every((client) => client.readyState === WebSocket.OPEN));
    await new Promise((resolve) => setTimeout(resolve, 50));
    const started = Date.now();
    balls.push({ seq: 1001, runs: 4 });
    await waitFor(() => received.every((messages) => messages.includes(1001)), 1000);
    expect(Date.now() - started).toBeLessThan(1000);

    const replay = connect(998);
    await waitFor(() => replayStarted);
    balls.push({ seq: 1002, runs: 6 });
    await waitFor(() => received.every((messages) => messages.includes(1002)), 1000);
    releaseReplay();
    await waitFor(() => replay.includes(1002));
    expect(replay).toEqual([999, 1000, 1001, 1002]);
    for (const messages of received) expect(messages).toEqual([1001, 1002]);
  } finally {
    releaseReplay();
    for (const client of clients) client.terminate();
    await stop();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("publishCommentary broadcasts commentary updates without affecting ball seq", async () => {
  const server = createServer();
  const stop = attachBallWebSocket(server, {
    pollMs: 60_000,
    matchHead: async () => 1,
    readBalls: async () => [],
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a TCP address");
  const client = new WebSocket(`ws://127.0.0.1:${address.port}/ws?matchId=demo&since=1`);
  const received: Array<{ type: string; seq: number; commentary?: string }> = [];
  client.on("message", (data) => {
    received.push(JSON.parse(data.toString()));
  });
  try {
    await waitFor(() => client.readyState === WebSocket.OPEN);
    await new Promise((resolve) => setTimeout(resolve, 30));
    stop.publishCommentary("demo", 1, "Crisp boundary through the covers!");
    stop.publishCommentary("other", 1, "Should not arrive here");
    await waitFor(() => received.length === 1);
    expect(received).toEqual([
      {
        type: "commentary",
        matchId: "demo",
        seq: 1,
        commentary: "Crisp boundary through the covers!",
      },
    ]);
  } finally {
    client.terminate();
    await stop();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("publishes ball, commentary, and chat across 2 WebSocket hub instances via pubsub", async () => {
  const handlers = new Set<(event: MatchPubSubEvent) => void>();
  const makeBus = (originId: string): MatchPubSub => ({
    originId,
    publish(event) {
      for (const handler of handlers) handler(event);
    },
    subscribe(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    async close() {},
  });

  const balls = [{ seq: 1, runs: 1 }];
  const server1 = createServer();
  const server2 = createServer();
  const stop1 = attachBallWebSocket(server1, {
    pollMs: 60_000,
    pubsub: makeBus("instance-1"),
    matchHead: async () => balls.at(-1)!.seq,
    readBalls: async (_id, since, limit) => balls.filter((b) => b.seq > since).slice(0, limit),
  });
  const stop2 = attachBallWebSocket(server2, {
    pollMs: 60_000,
    pubsub: makeBus("instance-2"),
    matchHead: async () => balls.at(-1)!.seq,
    readBalls: async (_id, since, limit) => balls.filter((b) => b.seq > since).slice(0, limit),
  });

  await new Promise<void>((resolve) => server1.listen(0, "127.0.0.1", resolve));
  await new Promise<void>((resolve) => server2.listen(0, "127.0.0.1", resolve));
  const addr1 = server1.address();
  const addr2 = server2.address();
  if (!addr1 || typeof addr1 === "string" || !addr2 || typeof addr2 === "string") {
    throw new Error("Expected TCP addresses");
  }

  const client1 = new WebSocket(`ws://127.0.0.1:${addr1.port}/ws?matchId=demo&since=1`);
  const client2 = new WebSocket(`ws://127.0.0.1:${addr2.port}/ws?matchId=demo&since=1`);
  const received1: Array<{ type: string; seq?: number; commentary?: string; message?: { id: string } }> = [];
  const received2: Array<{ type: string; seq?: number; commentary?: string; message?: { id: string } }> = [];
  client1.on("message", (data) => received1.push(JSON.parse(data.toString())));
  client2.on("message", (data) => received2.push(JSON.parse(data.toString())));

  try {
    await waitFor(() => client1.readyState === WebSocket.OPEN && client2.readyState === WebSocket.OPEN);
    await new Promise((resolve) => setTimeout(resolve, 30));

    // Instance 1 commits a ball, pushes commentary, broadcasts chat, and publishes innings summary.
    const nextBall = { matchId: "demo", seq: 2, runs: 6 };
    balls.push(nextBall);
    stop1.publish("demo", nextBall);
    stop1.publishCommentary("demo", 2, "Massive six over mid-wicket!");
    stop1.publishChat("demo", { id: "chat-1", text: "What a hit!" });
    stop1.publishInningsSummary("demo", {
      id: "sum-1",
      innings: 1,
      highlights: ["H1", "H2", "H3"],
    });

    await waitFor(() => received1.length === 4 && received2.length === 4, 1000);
    expect(received1.map((m) => m.type)).toEqual(["ball", "commentary", "chat", "innings_summary"]);
    expect(received2).toEqual(received1);
  } finally {
    client1.terminate();
    client2.terminate();
    await stop1();
    await stop2();
    await new Promise<void>((resolve) => server1.close(() => resolve()));
    await new Promise<void>((resolve) => server2.close(() => resolve()));
  }
});

test("publishChat broadcasts chat messages to matching match subscribers", async () => {
  const server = createServer();
  const stop = attachBallWebSocket(server, {
    pollMs: 60_000,
    matchHead: async () => 0,
    readBalls: async () => [],
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a TCP address");
  const client = new WebSocket(`ws://127.0.0.1:${address.port}/ws?matchId=demo&since=0`);
  const received: Array<{ type: string; matchId: string; message?: { id: string; text: string } }> = [];
  client.on("message", (data) => {
    received.push(JSON.parse(data.toString()));
  });
  try {
    await waitFor(() => client.readyState === WebSocket.OPEN);
    await new Promise((resolve) => setTimeout(resolve, 30));
    stop.publishChat("demo", { id: "c1", text: "What a six!" });
    stop.publishChat("other", { id: "c2", text: "Wrong match" });
    await waitFor(() => received.length === 1);
    expect(received).toEqual([
      {
        type: "chat",
        matchId: "demo",
        message: { id: "c1", text: "What a six!" },
      },
    ]);
  } finally {
    client.terminate();
    await stop();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("publishes ball, commentary, and chat across 2 WebSocket hub instances via pubsub", async () => {
  const handlers = new Set<(event: MatchPubSubEvent) => void>();
  const makeBus = (originId: string): MatchPubSub => ({
    originId,
    publish(event) {
      for (const handler of handlers) handler(event);
    },
    subscribe(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    async close() {},
  });

  const balls = [{ seq: 1, runs: 1 }];
  const server1 = createServer();
  const server2 = createServer();
  const stop1 = attachBallWebSocket(server1, {
    pollMs: 60_000,
    pubsub: makeBus("instance-1"),
    matchHead: async () => balls.at(-1)!.seq,
    readBalls: async (_id, since, limit) => balls.filter((b) => b.seq > since).slice(0, limit),
  });
  const stop2 = attachBallWebSocket(server2, {
    pollMs: 60_000,
    pubsub: makeBus("instance-2"),
    matchHead: async () => balls.at(-1)!.seq,
    readBalls: async (_id, since, limit) => balls.filter((b) => b.seq > since).slice(0, limit),
  });

  await new Promise<void>((resolve) => server1.listen(0, "127.0.0.1", resolve));
  await new Promise<void>((resolve) => server2.listen(0, "127.0.0.1", resolve));
  const addr1 = server1.address();
  const addr2 = server2.address();
  if (!addr1 || typeof addr1 === "string" || !addr2 || typeof addr2 === "string") {
    throw new Error("Expected TCP addresses");
  }

  const client1 = new WebSocket(`ws://127.0.0.1:${addr1.port}/ws?matchId=demo&since=1`);
  const client2 = new WebSocket(`ws://127.0.0.1:${addr2.port}/ws?matchId=demo&since=1`);
  const received1: Array<{ type: string; seq?: number; commentary?: string; message?: { id: string } }> = [];
  const received2: Array<{ type: string; seq?: number; commentary?: string; message?: { id: string } }> = [];
  client1.on("message", (data) => received1.push(JSON.parse(data.toString())));
  client2.on("message", (data) => received2.push(JSON.parse(data.toString())));

  try {
    await waitFor(() => client1.readyState === WebSocket.OPEN && client2.readyState === WebSocket.OPEN);
    await new Promise((resolve) => setTimeout(resolve, 30));

    // Instance 1 commits a ball, pushes commentary, broadcasts chat, and publishes innings summary.
    const nextBall = { matchId: "demo", seq: 2, runs: 6 };
    balls.push(nextBall);
    stop1.publish("demo", nextBall);
    stop1.publishCommentary("demo", 2, "Massive six over mid-wicket!");
    stop1.publishChat("demo", { id: "chat-1", text: "What a hit!" });
    stop1.publishInningsSummary("demo", {
      id: "sum-1",
      innings: 1,
      highlights: ["H1", "H2", "H3"],
    });

    await waitFor(() => received1.length === 4 && received2.length === 4, 1000);
    expect(received1.map((m) => m.type)).toEqual(["ball", "commentary", "chat", "innings_summary"]);
    expect(received2).toEqual(received1);
  } finally {
    client1.terminate();
    client2.terminate();
    await stop1();
    await stop2();
    await new Promise<void>((resolve) => server1.close(() => resolve()));
    await new Promise<void>((resolve) => server2.close(() => resolve()));
  }
});
