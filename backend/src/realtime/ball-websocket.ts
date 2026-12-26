import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { prisma } from "../lib/prisma.js";
import { createBallFeed, type ReadBalls } from "./ball-feed.js";

type Options = {
  readBalls?: ReadBalls;
  matchHead?: (matchId: string) => Promise<number | null>;
  pollMs?: number;
};

export function attachBallWebSocket(server: Server, options: Options = {}) {
  const readBalls: ReadBalls = options.readBalls ?? ((matchId, since, limit) =>
    prisma.ball.findMany({
      where: { matchId, seq: { gt: since } },
      orderBy: { seq: "asc" },
      take: limit,
    }));
  const matchHead = options.matchHead ?? (async (id: string) => {
    const match = await prisma.match.findUnique({
      where: { id },
      select: { balls: { select: { seq: true }, orderBy: { seq: "desc" }, take: 1 } },
    });
    return match ? (match.balls[0]?.seq ?? 0) : null;
  });
  let lastError = 0;
  const feed = createBallFeed(readBalls, {
    ...(options.pollMs === undefined ? {} : { pollMs: options.pollMs }),
    onError(error) {
      if (Date.now() - lastError < 10_000) return;
      lastError = Date.now();
      console.error("Ball feed read failed:", error instanceof Error ? error.name : "Unknown error");
    },
  });
  const wss = new WebSocketServer({ noServer: true });
  const checks = new Map<string, Promise<number | null>>();
  const matchSockets = new Map<string, Set<WebSocket>>();
  let stopped = false;

  function checkMatch(id: string) {
    const pending = checks.get(id);
    if (pending) return pending;
    const check = matchHead(id).finally(() => { checks.delete(id); });
    checks.set(id, check);
    return check;
  }

  function addSocket(matchId: string, ws: WebSocket) {
    let set = matchSockets.get(matchId);
    if (!set) {
      set = new Set();
      matchSockets.set(matchId, set);
    }
    set.add(ws);
  }

  function removeSocket(matchId: string, ws: WebSocket) {
    const set = matchSockets.get(matchId);
    if (!set) return;
    set.delete(ws);
    if (!set.size) matchSockets.delete(matchId);
  }

  function broadcastJson(matchId: string, payload: string) {
    const set = matchSockets.get(matchId);
    if (!set) return;
    for (const ws of set) {
      if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount <= 1_048_576) {
        ws.send(payload, (error) => {
          if (error) ws.terminate();
        });
      }
    }
  }

  function publishCommentary(matchId: string, seq: number, commentary: string) {
    broadcastJson(matchId, JSON.stringify({ type: "commentary", matchId, seq, commentary }));
  }

  function publishChat(matchId: string, message: unknown) {
    broadcastJson(matchId, JSON.stringify({ type: "chat", matchId, message }));
  }

  function upgrade(request: import("node:http").IncomingMessage, socket: import("node:stream").Duplex, head: Buffer) {
    let url: URL;
    try { url = new URL(request.url ?? "/", "http://localhost"); }
    catch { socket.destroy(); return; }
    if (url.pathname !== "/ws" || stopped) { socket.destroy(); return; }
    const matchId = url.searchParams.get("matchId");
    const rawSince = url.searchParams.get("since") ?? "0";
    const since = Number(rawSince);
    if (!matchId || !/^\d+$/.test(rawSince) || !Number.isSafeInteger(since)) {
      socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      ws.on("error", () => ws.terminate());
      void checkMatch(matchId).then((head) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        if (stopped) { ws.close(1001); return; }
        if (head === null) { ws.close(1008, "Match not found"); return; }
        if (since > head) { ws.close(1008, "Cursor is ahead of feed"); return; }
        addSocket(matchId, ws);
        const unsubscribe = feed.subscribe(matchId, since, head, (ball) => {
          if (ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 1_048_576) return false;
          ws.send(JSON.stringify({ ...ball, type: "ball" }), (error) => {
            if (error) ws.terminate();
          });
          return true;
        }, () => ws.close(1013, "Reconnect to resume"));
        ws.once("close", () => {
          removeSocket(matchId, ws);
          unsubscribe();
        });
      }).catch(() => { if (ws.readyState === WebSocket.OPEN) ws.close(1011, "Feed unavailable"); });
    });
  }

  server.on("upgrade", upgrade);

  async function stop() {
    stopped = true;
    server.off("upgrade", upgrade);
    matchSockets.clear();
    for (const ws of wss.clients) ws.terminate();
    await feed.stop();
    await new Promise<void>((resolve) => wss.close(() => resolve()));
  }

  return Object.assign(stop, { publish: feed.publish, publishCommentary, publishChat });
}
