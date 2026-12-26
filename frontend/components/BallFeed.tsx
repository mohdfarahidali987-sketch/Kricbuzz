import {
  formatBallOver,
  getBallChipClass,
  getBallDescription,
  getBallShortLabel,
  type Ball,
} from "@/lib/types";

interface BallFeedProps {
  balls: Ball[];
  loading: boolean;
  latestSeq: number | null;
}

interface OverGroup {
  key: string;
  innings: number;
  over: number;
  totalRuns: number;
  wickets: number;
  balls: Ball[];
}

export function BallFeed({ balls, loading, latestSeq }: BallFeedProps) {
  if (loading) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 h-4 w-36 animate-pulse rounded bg-slate-200" />
        <div className="space-y-3">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="flex items-center gap-3">
              <div className="h-4 w-10 animate-pulse rounded bg-slate-200" />
              <div className="h-8 w-8 animate-pulse rounded-full bg-slate-200" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-slate-200" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const ordered = [...balls].sort((a, b) => b.seq - a.seq);
  const groups: OverGroup[] = [];
  const groupMap = new Map<string, OverGroup>();

  for (const ball of ordered) {
    const key = `${ball.innings}-${ball.over}`;
    let group = groupMap.get(key);
    if (!group) {
      group = {
        key,
        innings: ball.innings,
        over: ball.over,
        totalRuns: 0,
        wickets: 0,
        balls: [],
      };
      groupMap.set(key, group);
      groups.push(group);
    }
    group.totalRuns += ball.runs;
    group.wickets += ball.wicket ? 1 : 0;
    group.balls.push(ball);
  }

  return (
    <section
      aria-label="Ball-by-ball commentary feed"
      className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-slate-100 bg-[#f8fafc] px-4 py-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
          Ball-by-Ball Feed
        </h2>
        <span className="text-xs text-slate-500 tabular-nums">
          {balls.length} {balls.length === 1 ? "ball" : "balls"}
        </span>
      </div>

      {groups.length === 0 ? (
        <div className="px-4 py-10 text-center">
          <p className="text-sm font-semibold text-slate-700">No deliveries bowled yet</p>
          <p className="mt-1 text-xs text-slate-500">
            New balls stream here automatically as soon as the match is live.
          </p>
        </div>
      ) : (
        <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100">
          {groups.map((group) => (
            <div key={group.key}>
              <div className="sticky top-0 z-10 flex items-center justify-between bg-[#e6f5f1] px-4 py-1.5 text-xs font-bold text-[#005f49]">
                <span>
                  Innings {group.innings} · Over {group.over + 1}
                </span>
                <span className="tabular-nums">
                  {group.totalRuns} {group.totalRuns === 1 ? "run" : "runs"}
                  {group.wickets > 0 ? ` · ${group.wickets} wkt` : ""}
                </span>
              </div>

              <ul className="divide-y divide-slate-100">
                {group.balls.map((ball) => {
                  const isNewest = latestSeq !== null && ball.seq === latestSeq;
                  return (
                    <li
                      key={ball.seq}
                      className={`flex items-start gap-3 px-4 py-3 ${
                        isNewest ? "animate-ball-pop" : "bg-white"
                      }`}
                    >
                      <span className="w-10 shrink-0 pt-1 text-xs font-bold text-slate-500 tabular-nums">
                        {formatBallOver(ball)}
                      </span>
                      <span
                        aria-label={`${getBallDescription(ball)}`}
                        className={`inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full border px-1.5 text-xs font-extrabold tabular-nums ${getBallChipClass(ball)}`}
                      >
                        {getBallShortLabel(ball)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {getBallDescription(ball)}
                          </span>
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            #{ball.seq}
                          </span>
                        </div>
                        {ball.commentary ? (
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                            <span className="mr-1.5 inline-block rounded bg-[#e6f5f1] px-1 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[#007a5e] align-middle">
                              AI
                            </span>
                            {ball.commentary}
                          </p>
                        ) : (
                          <p className="mt-0.5 text-xs text-slate-400">
                            {isNewest
                              ? "Generating AI commentary…"
                              : `${ball.event ? ball.event.replaceAll("_", " ") : "Delivery recorded"}${ball.extras > 0 ? ` · ${ball.extras} extra` : ""}`}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
