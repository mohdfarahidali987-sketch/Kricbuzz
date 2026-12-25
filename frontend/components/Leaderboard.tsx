import type { LeaderboardEntry } from "@/lib/types";
import { useAuth } from "@/lib/auth-context";

interface LeaderboardProps {
  entries: LeaderboardEntry[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

function rankBadge(rank: number): string {
  if (rank === 1) return "bg-amber-400 text-slate-900";
  if (rank === 2) return "bg-slate-300 text-slate-900";
  if (rank === 3) return "bg-orange-300 text-slate-900";
  return "bg-slate-100 text-slate-600";
}

export function Leaderboard({
  entries,
  loading,
  error,
  onRefresh,
}: LeaderboardProps) {
  const { user } = useAuth();

  return (
    <section
      aria-label="Prediction leaderboard"
      className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-slate-100 bg-[#f8fafc] px-4 py-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
          Leaderboard
        </h2>
        <button
          type="button"
          onClick={onRefresh}
          className="text-[11px] font-semibold text-[#007a5e] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009270] rounded cursor-pointer"
        >
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="space-y-2 p-4">
          {[1, 2, 3].map((row) => (
            <div key={row} className="h-9 animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="p-4 text-center">
          <p className="text-xs text-red-700">{error}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="mt-2 rounded bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : entries.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <p className="text-sm font-semibold text-slate-700">No scores yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Rankings update after the first predicted over finishes.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-2 w-14">Rank</th>
                <th className="px-2 py-2">Fan</th>
                <th className="px-4 py-2 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((entry) => {
                const isMe = user && entry.name === user.name;
                return (
                  <tr
                    key={`${entry.rank}-${entry.name}`}
                    className={isMe ? "bg-[#e6f5f1]" : "bg-white"}
                  >
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold tabular-nums ${rankBadge(entry.rank)}`}
                      >
                        {entry.rank}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 font-semibold text-slate-900">
                      {entry.name}
                      {isMe && (
                        <span className="ml-1.5 text-[10px] font-bold uppercase text-[#007a5e]">
                          (You)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-extrabold text-slate-900 tabular-nums">
                      {entry.points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
