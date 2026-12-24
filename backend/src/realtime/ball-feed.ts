export type FeedBall = { seq: number };
export type ReadBalls = (matchId: string, since: number, limit: number) => Promise<FeedBall[]>;

type Subscriber = {
  cursor: number;
  send: (ball: FeedBall) => boolean;
  close: () => void;
  active: boolean;
  replaying: boolean;
  replayRunning: boolean;
};

type Group = {
  matchId: string;
  tail: number;
  subscribers: Set<Subscriber>;
  running: boolean;
  requested: boolean;
  reads: Map<number, Promise<FeedBall[]>>;
};

export function createBallFeed(
  readBalls: ReadBalls,
  options: { pollMs?: number; batchSize?: number; onError?: (error: unknown) => void } = {},
) {
  const pollMs = options.pollMs ?? 250;
  const batchSize = options.batchSize ?? 500;
  const groups = new Map<string, Group>();
  const tasks = new Set<Promise<void>>();
  let stopped = false;

  function track(task: Promise<void>) {
    tasks.add(task);
    void task.then(() => tasks.delete(task), () => tasks.delete(task));
  }

  function remove(group: Group, subscriber: Subscriber) {
    subscriber.active = false;
    group.subscribers.delete(subscriber);
    if (!group.subscribers.size && groups.get(group.matchId) === group) groups.delete(group.matchId);
  }

  function deliver(group: Group, subscriber: Subscriber, ball: FeedBall) {
    if (!subscriber.active || ball.seq <= subscriber.cursor) return;
    let sent = false;
    try { sent = subscriber.send(ball); } catch { /* connection closed */ }
    if (sent) subscriber.cursor = ball.seq;
    else {
      remove(group, subscriber);
      subscriber.close();
    }
  }

  function broadcast(group: Group, ball: FeedBall) {
    if (ball.seq <= group.tail) return;
    group.tail = ball.seq;
    for (const subscriber of group.subscribers) {
      if (!subscriber.replaying) deliver(group, subscriber, ball);
    }
  }

  // Concurrent reconnects at the same cursor share a database read.
  function read(group: Group, since: number) {
    const existing = group.reads.get(since);
    if (existing) return existing;
    const pending = Promise.resolve().then(() => readBalls(group.matchId, since, batchSize));
    group.reads.set(since, pending);
    void pending.then(
      () => { group.reads.delete(since); },
      () => { group.reads.delete(since); },
    );
    return pending;
  }

  async function pumpLive(group: Group) {
    for (let page = 0; page < 4 && !stopped && group.subscribers.size; page++) {
      const balls = await read(group, group.tail);
      for (const ball of balls) {
        broadcast(group, ball);
      }
      if (balls.length < batchSize) return;
    }
    if (group.subscribers.size) group.requested = true;
  }

  async function pumpReplay(group: Group, subscriber: Subscriber) {
    for (let page = 0; page < 4 && !stopped && subscriber.active; page++) {
      if (subscriber.cursor >= group.tail) {
        subscriber.replaying = false;
        return;
      }
      const balls = await read(group, subscriber.cursor);
      if (!balls.length) return;
      for (const ball of balls) {
        if (!subscriber.active || subscriber.cursor >= group.tail) break;
        deliver(group, subscriber, ball);
      }
    }
    if (subscriber.active && subscriber.cursor >= group.tail) subscriber.replaying = false;
  }

  function requestReplay(group: Group, subscriber: Subscriber) {
    if (stopped || !subscriber.active || !subscriber.replaying || subscriber.replayRunning) return;
    subscriber.replayRunning = true;
    const before = subscriber.cursor;
    const task = pumpReplay(group, subscriber)
      .catch((error: unknown) => { options.onError?.(error); })
      .finally(() => {
        subscriber.replayRunning = false;
        // Continue a large replay immediately when progress was made.
        if (subscriber.replaying && subscriber.cursor > before && !stopped) {
          queueMicrotask(() => requestReplay(group, subscriber));
        }
      });
    track(task);
  }

  function requestLive(group: Group) {
    if (stopped || !group.subscribers.size) return;
    if (group.running) {
      group.requested = true;
      return;
    }
    group.running = true;
    group.requested = false;
    const task = pumpLive(group)
      .catch((error: unknown) => { options.onError?.(error); })
      .finally(() => {
        group.running = false;
        if (group.requested && !stopped) queueMicrotask(() => requestLive(group));
      });
    track(task);
  }

  const timer = setInterval(() => {
    for (const group of groups.values()) {
      requestLive(group);
      for (const subscriber of group.subscribers) requestReplay(group, subscriber);
    }
  }, pollMs);
  timer.unref();

  function subscribe(
    matchId: string, since: number, head: number,
    send: Subscriber["send"], close: Subscriber["close"],
  ) {
    if (stopped) throw new Error("Ball feed stopped");
    let group = groups.get(matchId);
    if (!group) {
      group = { matchId, tail: head, subscribers: new Set(), running: false, requested: false, reads: new Map() };
      groups.set(matchId, group);
    }
    const subscriber: Subscriber = {
      cursor: since, send, close, active: true,
      replaying: since < group.tail, replayRunning: false,
    };
    group.subscribers.add(subscriber);
    requestLive(group);
    requestReplay(group, subscriber);
    return () => remove(group, subscriber);
  }

  async function stop() {
    stopped = true;
    clearInterval(timer);
    for (const group of groups.values()) {
      for (const subscriber of [...group.subscribers]) {
        remove(group, subscriber);
        subscriber.close();
      }
    }
    await Promise.all(tasks);
  }

  function publish(matchId: string, ball: FeedBall) {
    const group = groups.get(matchId);
    if (!group) return;
    // If another instance wrote intervening balls, read those first.
    if (ball.seq === group.tail + 1) broadcast(group, ball);
    else requestLive(group);
  }

  return { subscribe, publish, stop };
}
