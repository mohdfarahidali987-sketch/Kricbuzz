import { test, expect } from "@jest/globals";
import { createServer } from "node:http";
import { WebSocket } from "ws";
import { attachBallWebSocket } from "../src/realtime/ball-websocket.js";
import { createBallFeed } from "../src/realtime/ball-feed.js";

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
