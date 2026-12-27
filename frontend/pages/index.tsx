import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Layout } from "@/components/Layout";
import { api } from "@/lib/api";
import { getBattingTeam, type Match } from "@/lib/types";

export default function HomePage() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMatches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.listMatches();
      setMatches(Array.isArray(data.matches) ? data.matches : []);
    } catch {
      setError("Could not load matches. Make sure the backend server is running.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMatches();
  }, [loadMatches]);

  const featured = matches.find((m) => m.id === "demo") ?? matches.find((m) => m.status === "LIVE") ?? matches[0];
  const others = featured ? matches.filter((m) => m.id !== featured.id) : [];

  return (
    <Layout title="Krikbuzz Live — Live Cricket Matches">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            Live &amp; Recent Matches
          </h1>
          <p className="text-xs text-slate-600">
            Real-time scores updated ball by ball with predictions, chat, and Q&amp;A.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadMatches()}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009270] cursor-pointer"
        >
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="h-44 animate-pulse rounded-lg border border-slate-200 bg-white" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div key={item} className="h-32 animate-pulse rounded-lg border border-slate-200 bg-white" />
            ))}
          </div>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-white p-6 text-center shadow-xs"
        >
          <p className="text-sm font-semibold text-red-700">{error}</p>
          <button
            type="button"
            onClick={() => void loadMatches()}
            className="mt-3 rounded-md bg-[#009270] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#007a5e] cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : !featured ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center shadow-xs">
          <p className="text-sm font-semibold text-slate-800">No matches available yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Start the backend simulator to spin up the always-live demo match.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <Link
            href={`/matches/${encodeURIComponent(featured.id)}`}
            className="block overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs transition hover:border-[#009270] hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009270]"
          >
            <div className="flex items-center justify-between border-b border-slate-100 bg-[#009270] px-5 py-2 text-xs font-bold text-white">
              <span className="uppercase tracking-wider">
                Featured Match · {featured.format}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    featured.status === "LIVE" ? "bg-red-400 animate-pulse" : "bg-white/70"
                  }`}
                  aria-hidden="true"
                />
                {featured.status}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <div className="text-xs font-medium text-slate-500">{featured.venue}</div>
                <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                  {featured.homeTeam} <span className="font-normal text-slate-400">vs</span>{" "}
                  {featured.awayTeam}
                </h2>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="text-xs font-bold uppercase text-[#007a5e]">
                    {getBattingTeam(featured)}
                  </span>
                  <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                    {featured.runs}/{featured.wickets}
                  </span>
                  <span className="text-sm font-medium text-slate-500 tabular-nums">
                    ({featured.overs} ov · CRR {Number(featured.runRate ?? 0).toFixed(2)})
                  </span>
                </div>
              </div>

              <span className="inline-flex items-center rounded-md bg-[#e6f5f1] px-4 py-2 text-xs font-bold text-[#007a5e]">
                Open Match Centre →
              </span>
            </div>
          </Link>

          {others.length > 0 && (
            <div>
              <h2 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Other Matches
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {others.map((match) => (
                  <Link
                    key={match.id}
                    href={`/matches/${encodeURIComponent(match.id)}`}
                    className="block rounded-lg border border-slate-200 bg-white p-4 shadow-xs transition hover:border-[#009270] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009270]"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-500 uppercase">{match.format}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 ${
                          match.status === "LIVE"
                            ? "bg-red-50 text-red-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {match.status}
                      </span>
                    </div>
                    <div className="mt-2 text-sm font-extrabold text-slate-900">
                      {match.homeTeam} vs {match.awayTeam}
                    </div>
                    <div className="mt-1 flex items-baseline gap-2 text-sm tabular-nums">
                      <span className="font-bold text-slate-900">
                        {match.runs}/{match.wickets}
                      </span>
                      <span className="text-xs text-slate-500">({match.overs} ov)</span>
                    </div>
                    <div className="mt-1 truncate text-xs text-slate-500">{match.venue}</div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Layout>
  );
}
