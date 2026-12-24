import type { Prisma } from "../../../db/generated/prisma/index.js";
import { prisma } from "../lib/prisma.js";
import { PredictionError, scorePrediction } from "../domain/prediction.js";

export type OverKey = { matchId: string; innings: number; over: number };

function validateKey(key: OverKey) {
  if (!key.matchId || !Number.isSafeInteger(key.innings) || key.innings < 1 ||
      !Number.isSafeInteger(key.over) || key.over < 0) {
    throw new PredictionError(400, "Invalid match, innings or over");
  }
}

// Predictions and simulator transitions lock the same over row.
export async function lockOver(tx: Prisma.TransactionClient, key: OverKey) {
  validateKey(key);
  const rows = await tx.$queryRaw<Array<{ id: string; status: string; actualRuns: number | null }>>`
    SELECT "id", "status"::text AS "status", "actualRuns" FROM "MatchOver"
    WHERE "matchId" = ${key.matchId} AND "innings" = ${key.innings} AND "over" = ${key.over}
    FOR UPDATE
  `;
  const row = rows[0];
  if (!row) throw new PredictionError(404, "Over not found");
  return row;
}

export async function openOver(tx: Prisma.TransactionClient, key: OverKey) {
  validateKey(key);
  return tx.matchOver.upsert({
    where: { matchId_innings_over: key },
    create: key,
    update: {},
  });
}

export async function startOver(tx: Prisma.TransactionClient, key: OverKey) {
  const row = await lockOver(tx, key);
  if (row.status === "IN_PROGRESS") return row;
  if (row.status !== "OPEN") throw new PredictionError(409, "Over cannot be started");
  return tx.matchOver.update({ where: { id: row.id }, data: { status: "IN_PROGRESS" } });
}

export async function finishOver(tx: Prisma.TransactionClient, key: OverKey, actualRuns: number) {
  scorePrediction("0-5", actualRuns);
  const row = await lockOver(tx, key);
  if (row.status === "COMPLETE" && row.actualRuns === actualRuns) return row;
  if (row.status !== "IN_PROGRESS") throw new PredictionError(409, "Over is not in progress");

  const buckets = [
    { bucket: "0-5", values: ["0-5", "0–5"] },
    { bucket: "6-10", values: ["6-10", "6–10"] },
    { bucket: "11+", values: ["11+"] },
  ] as const;
  const invalid = await tx.prediction.count({
    where: { ...key, scoredAt: null, bucket: { notIn: buckets.flatMap((entry) => [...entry.values]) } },
  });
  if (invalid) throw new PredictionError(409, "Stored prediction has an invalid bucket");
  const scoredAt = new Date();
  for (const entry of buckets) {
    await tx.prediction.updateMany({
      where: { ...key, scoredAt: null, bucket: { in: [...entry.values] } },
      data: { points: scorePrediction(entry.bucket, actualRuns), scoredAt },
    });
  }
  return tx.matchOver.update({
    where: { id: row.id }, data: { status: "COMPLETE", actualRuns },
  });
}

export const overLifecycle = {
  open: (key: OverKey) => prisma.$transaction((tx) => openOver(tx, key)),
  start: (key: OverKey) => prisma.$transaction((tx) => startOver(tx, key)),
  finish: (key: OverKey, actualRuns: number) => prisma.$transaction((tx) => finishOver(tx, key, actualRuns)),
};
