export type Bucket = "0-5" | "6-10" | "11+";

export class PredictionError extends Error {
  constructor(public readonly status: 400 | 404 | 409, message: string) {
    super(message);
  }
}

export function normalizeBucket(value: unknown): Bucket | null {
  if (value === "0-5" || value === "0–5") return "0-5";
  if (value === "6-10" || value === "6–10") return "6-10";
  if (value === "11+") return "11+";
  return null;
}

export function scorePrediction(bucket: Bucket, actualRuns: number): number {
  if (!Number.isSafeInteger(actualRuns) || actualRuns < 0) {
    throw new PredictionError(400, "actualRuns must be a non-negative integer");
  }
  const buckets: Bucket[] = ["0-5", "6-10", "11+"];
  const actual: Bucket = actualRuns <= 5 ? "0-5" : actualRuns <= 10 ? "6-10" : "11+";
  const distance = Math.abs(buckets.indexOf(bucket) - buckets.indexOf(actual));
  return distance === 0 ? 10 : distance === 1 ? 3 : 0;
}
