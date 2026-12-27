import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";

export type MatchPubSubEvent =
  | {
      kind: "ball";
      originId: string;
      matchId: string;
      ball: { matchId: string; seq: number };
    }
  | {
      kind: "commentary";
      originId: string;
      matchId: string;
      seq: number;
      commentary: string;
    }
  | {
      kind: "chat";
      originId: string;
      matchId: string;
      message: unknown;
    }
  | {
      kind: "innings_summary";
      originId: string;
      matchId: string;
      summary: unknown;
    };

export type MatchPubSub = {
  readonly originId: string;
  publish: (event: MatchPubSubEvent) => void;
  subscribe: (handler: (event: MatchPubSubEvent) => void) => () => void;
  close: () => Promise<void>;
};

const MATCH_CHANNEL = "krikbuzz:match:events";

export function createRedisPubSub(
  redisUrl: string,
  options: { onError?: (error: unknown) => void } = {},
): MatchPubSub {
  const originId = process.env["INSTANCE_ID"]?.trim() || randomUUID();
  const pub = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 3 });
  const sub = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: null });
  const handlers = new Set<(event: MatchPubSubEvent) => void>();

  pub.on("error", (error: unknown) => options.onError?.(error));
  sub.on("error", (error: unknown) => options.onError?.(error));

  sub.on("message", (channel: string, raw: string) => {
    if (channel !== MATCH_CHANNEL) return;
    try {
      const parsed = JSON.parse(raw) as MatchPubSubEvent;
      if (!parsed || typeof parsed !== "object" || !("kind" in parsed)) return;
      for (const handler of handlers) {
        handler(parsed);
      }
    } catch {
      // Ignore malformed pub/sub message
    }
  });

  void sub
    .connect()
    .then(() => sub.subscribe(MATCH_CHANNEL))
    .catch((error: unknown) => options.onError?.(error));
  void pub.connect().catch((error: unknown) => options.onError?.(error));

  return {
    originId,
    publish(event) {
      const payload = JSON.stringify(event);
      void pub.publish(MATCH_CHANNEL, payload).catch((error: unknown) => {
        options.onError?.(error);
      });
    },
    subscribe(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    async close() {
      handlers.clear();
      await Promise.allSettled([
        sub.unsubscribe(MATCH_CHANNEL).then(() => sub.quit()),
        pub.quit(),
      ]);
    },
  };
}
