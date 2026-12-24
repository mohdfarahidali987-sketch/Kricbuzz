import type { Prisma } from "../../../db/generated/prisma/index.js";
import { prisma } from "../lib/prisma.js";
import { advanceScore, generateDelivery, nextOver } from "../domain/delivery.js";
import { finishOver, openOver, startOver, type OverKey } from "./over.service.js";

const DEMO_ID = "demo";
// Leave a small margin for database and timer latency.
const INTERVAL_MS = 2_800;
type Transaction = Prisma.TransactionClient;

async function lockDemo(tx: Transaction) {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "Match" WHERE "id" = ${DEMO_ID} FOR NO KEY UPDATE
  `;
  if (!rows.length) throw new Error("Demo match not found");
  return tx.match.findUniqueOrThrow({ where: { id: DEMO_ID } });
}

function currentKey(innings: number, legalBalls: number): OverKey {
  return { matchId: DEMO_ID, innings, over: Math.floor(legalBalls / 6) };
}

async function openUpcoming(tx: Transaction, key: OverKey) {
  await openOver(tx, key);
  await openOver(tx, { matchId: DEMO_ID, ...nextOver(key.innings, key.over) });
}

export async function ensureDemoMatch() {
  return prisma.$transaction(async (tx) => {
    await tx.match.upsert({
      where: { id: DEMO_ID },
      create: {
        id: DEMO_ID, homeTeam: "India", awayTeam: "Australia",
        format: "T20", venue: "Demo Stadium", status: "LIVE",
      },
      update: {},
    });
    const match = await lockDemo(tx);
    if (match.status !== "LIVE") throw new Error("Existing demo match is not LIVE");
    if (match.simulatedAt === null &&
        (match.runs !== 0 || match.wickets !== 0 || match.legalBalls !== 0 ||
          await tx.ball.count({ where: { matchId: DEMO_ID } }) > 0)) {
      throw new Error("Existing demo data needs a simulator state before it can be resumed");
    }
    if (match.legalBalls >= 120) throw new Error("Invalid demo innings state");
    await openUpcoming(tx, currentKey(match.currentInnings, match.legalBalls));
  }, {
  maxWait: 10_000,
  timeout: 15_000,
});
}

// One committed delivery per tick. The match row also coordinates multiple server instances.
export async function simulateDemoBall() {
  return prisma.$transaction(async (tx) => {
    const match = await lockDemo(tx);
    if (match.status !== "LIVE") return { ball: null, retryAfterMs: INTERVAL_MS };
    const [clock] = await tx.$queryRaw<Array<{ now: Date }>>`SELECT clock_timestamp() AS "now"`;
    if (!clock) throw new Error("Database clock unavailable");
    const elapsed = match.simulatedAt ? clock.now.getTime() - match.simulatedAt.getTime() : INTERVAL_MS;
    if (elapsed < INTERVAL_MS) return { ball: null, retryAfterMs: INTERVAL_MS - elapsed };

    const key = currentKey(match.currentInnings, match.legalBalls);
    if (match.legalBalls % 6 === 0) await openUpcoming(tx, key);
    await startOver(tx, key);

    const delivery = generateDelivery();
    const last = await tx.ball.aggregate({ where: { matchId: DEMO_ID }, _max: { seq: true } });
    const ball = await tx.ball.create({
      data: {
        matchId: DEMO_ID, seq: (last._max.seq ?? 0) + 1,
        innings: key.innings, over: key.over, ballInOver: match.legalBalls % 6 + 1,
        ...delivery,
      },
    });
    const score = advanceScore(match, delivery);

    if (score.overEnded || score.inningsEnded) {
      const total = await tx.ball.aggregate({ where: key, _sum: { runs: true } });
      await finishOver(tx, key, total._sum.runs ?? 0);
    }

    if (score.inningsEnded) {
      // An upcoming over can have predictions when an innings ends early.
      await tx.matchOver.updateMany({
        where: { matchId: DEMO_ID, innings: key.innings, status: "OPEN" },
        data: { status: "CANCELLED" },
      });
      const next = { matchId: DEMO_ID, innings: key.innings + 1, over: 0 };
      await openOver(tx, next);
      await tx.match.update({
        where: { id: DEMO_ID },
        data: {
          currentInnings: next.innings, legalBalls: 0, runs: 0, wickets: 0,
          overs: "0.0", runRate: 0, simulatedAt: clock.now,
        },
      });
    } else {
      await tx.match.update({
        where: { id: DEMO_ID },
        data: {
          legalBalls: score.legalBalls, runs: score.runs, wickets: score.wickets,
          overs: score.overs, runRate: score.runRate, simulatedAt: clock.now,
        },
      });
    }
    return { ball, retryAfterMs: INTERVAL_MS };
  }, { timeout: 15_000 });
}

export function startBallSimulator(onBall?: (ball: { matchId: string; seq: number }) => void) {
  if (process.env["BALL_SIMULATOR_ENABLED"] === "false") return async () => {};
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let initialized = false;
  let running: Promise<void> | undefined;

  function launch() {
    running = run();
  }

  async function run() {
    if (stopped) return;
    const started = Date.now();
    let delay = INTERVAL_MS;
    let accountForElapsed = false;
    try {
      if (!initialized) {
        await ensureDemoMatch();
        initialized = true;
        console.log("Ball simulator ready for match demo");
      } else {
        const result = await simulateDemoBall();
        if (result.ball) onBall?.(result.ball);
        delay = result.retryAfterMs;
        accountForElapsed = true;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error("Ball simulator could not advance:", message.split("\n").at(-1));
    } finally {
      const elapsed = accountForElapsed ? Date.now() - started : 0;
      if (!stopped) timer = setTimeout(launch, Math.max(50, delay - elapsed));
    }
  }

  launch();
  return async () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    await running;
  };
}
