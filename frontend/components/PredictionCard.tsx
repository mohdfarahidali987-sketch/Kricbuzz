import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  getNextPredictionTarget,
  type Match,
  type Prediction,
  type PredictionBucket,
} from "@/lib/types";

const BUCKETS: Array<{ value: PredictionBucket; label: string; hint: string }> = [
  { value: "0-5", label: "0–5", hint: "Quiet over" },
  { value: "6-10", label: "6–10", hint: "Balanced" },
  { value: "11+", label: "11+", hint: "Big over" },
];

interface PredictionCardProps {
  match: Match;
  predictions: Prediction[];
  loading: boolean;
  onCreated: (prediction: Prediction) => void;
}

export function PredictionCard({
  match,
  predictions,
  loading,
  onCreated,
}: PredictionCardProps) {
  const { user, token } = useAuth();
  const router = useRouter();
  const [submitting, setSubmitting] = useState<PredictionBucket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const target = getNextPredictionTarget(match);
  const existingForTarget = predictions.find(
    (item) => item.innings === target.innings && item.over === target.over,
  );
  const recentPredictions = [...predictions].reverse().slice(0, 5);

  const submitPrediction = async (bucket: PredictionBucket) => {
    if (!token) return;
    setSubmitting(bucket);
    setError(null);
    setSuccess(null);
    try {
      const { prediction } = await api.createPrediction(
        match.id,
        { innings: target.innings, over: target.over, bucket },
        token,
      );
      onCreated(prediction);
      setSuccess(
        `Locked in ${bucket} runs for Innings ${target.innings}, Over ${target.over + 1}.`,
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Could not save prediction. Please try again.");
      }
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <section
      aria-label="Over predictions"
      className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-slate-100 bg-[#f8fafc] px-4 py-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
          Predict Next Over
        </h2>
        <span className="rounded-full bg-[#e6f5f1] px-2 py-0.5 text-[11px] font-bold text-[#007a5e]">
          Inn {target.innings} · Over {target.over + 1}
        </span>
      </div>

      <div className="p-4">
        <p className="text-xs text-slate-600">
          How many runs in <strong className="text-slate-900">Over {target.over + 1}</strong>?
          Exact pick earns <strong className="text-[#007a5e]">10 pts</strong>, adjacent earns{" "}
          <strong className="text-slate-800">3 pts</strong>.
        </p>

        {!user ? (
          <div className="mt-3 rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center">
            <p className="text-xs font-medium text-slate-700">
              Sign in to lock your prediction and climb the leaderboard.
            </p>
            <Link
              href={`/login?next=${encodeURIComponent(router.asPath)}`}
              className="mt-2.5 inline-block rounded-md bg-[#009270] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#007a5e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009270]"
            >
              Log in to Predict
            </Link>
          </div>
        ) : existingForTarget ? (
          <div className="mt-3 rounded-md border border-emerald-200 bg-[#e6f5f1] px-3 py-2.5 text-sm">
            <div className="font-bold text-[#005f49]">
              Your pick: <span className="tabular-nums">{existingForTarget.bucket}</span> runs
            </div>
            <p className="mt-0.5 text-xs text-[#007a5e]">
              {existingForTarget.scoredAt
                ? `Scored: +${existingForTarget.points ?? 0} pts`
                : "Locked in — points appear once this over completes."}
            </p>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {BUCKETS.map((bucket) => (
              <button
                key={bucket.value}
                type="button"
                disabled={submitting !== null}
                onClick={() => void submitPrediction(bucket.value)}
                className="flex flex-col items-center justify-center rounded-md border border-slate-300 bg-white px-2 py-2.5 transition hover:border-[#009270] hover:bg-[#e6f5f1] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009270] cursor-pointer"
              >
                <span className="text-base font-extrabold text-slate-900 tabular-nums">
                  {submitting === bucket.value ? "…" : bucket.label}
                </span>
                <span className="text-[10px] font-medium text-slate-500">{bucket.hint}</span>
              </button>
            ))}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
          >
            {success}
          </div>
        )}

        {user && (
          <div className="mt-4 border-t border-slate-100 pt-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Your Recent Picks
            </h3>
            {loading ? (
              <div className="mt-2 space-y-1.5">
                <div className="h-6 animate-pulse rounded bg-slate-100" />
                <div className="h-6 animate-pulse rounded bg-slate-100" />
              </div>
            ) : recentPredictions.length === 0 ? (
              <p className="mt-1.5 text-xs text-slate-400">
                No predictions yet for this match.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {recentPredictions.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-medium text-slate-700 tabular-nums">
                      Inn {item.innings} · Over {item.over + 1}{" "}
                      <strong className="ml-1 text-slate-900">{item.bucket}</strong>
                    </span>
                    {item.scoredAt ? (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                          (item.points ?? 0) === 10
                            ? "bg-emerald-100 text-emerald-800"
                            : (item.points ?? 0) === 3
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        +{item.points ?? 0} pts
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-400">Pending</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
