import {
  getBallChipClass,
  getBallShortLabel,
  getBattingTeam,
  getBowlingTeam,
  type Ball,
  type Match,
  type WsStatus,
} from "@/lib/types";

interface ScoreboardProps {
  match: Match;
  balls: Ball[];
  wsStatus: WsStatus;
  lastSeq: number;
  isAdmin: boolean;
  simulating: boolean;
  simulateError: string | null;
  lastWicketSeq: number | null;
  onSimulate: () => void;
}

const WS_BADGE: Record<WsStatus, { label: string; dot: string; bg: string }> = {
  live: {
    label: "LIVE",
    dot: "bg-emerald-500 animate-pulse",
    bg: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  connecting: {
    label: "CONNECTING",
    dot: "bg-amber-500 animate-pulse",
    bg: "bg-amber-50 text-amber-800 border-amber-200",
  },
  reconnecting: {
    label: "RECONNECTING",
    dot: "bg-amber-500 animate-pulse",
    bg: "bg-amber-50 text-amber-800 border-amber-200",
  },
  offline: {
    label: "OFFLINE",
    dot: "bg-slate-400",
    bg: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

export function Scoreboard({
  match,
  balls,
  wsStatus,
  lastSeq,
  isAdmin,
  simulating,
  simulateError,
  lastWicketSeq,
  onSimulate,
}: ScoreboardProps) {
  const battingTeam = getBattingTeam(match);
  const bowlingTeam = getBowlingTeam(match);
  const badge = WS_BADGE[wsStatus];

  const currentOverIndex = Math.floor(match.legalBalls / 6);
  const thisOverBalls = balls.filter(
    (ball) => ball.innings === match.currentInnings && ball.over === currentOverIndex,
  );
  const displayOverBalls =
    thisOverBalls.length > 0
      ? thisOverBalls
      : balls.filter(
          (ball) =>
            ball.innings === match.currentInnings &&
            ball.over === Math.max(0, currentOverIndex - 1),
        );

  const isRecentWicket =
    lastWicketSeq !== null && balls[balls.length - 1]?.seq === lastWicketSeq;

  return (
    <section
      aria-label="Live scoreboard"
      className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#f8fafc] px-4 py-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-bold text-slate-900">
            {match.homeTeam} vs {match.awayTeam}
          </span>
          <span aria-hidden="true" className="text-slate-300">•</span>
          <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700">
            {match.format}
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-slate-300">•</span>
          <span className="hidden sm:inline truncate">{match.venue}</span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${badge.bg}`}
            role="status"
          >
            <span className={`h-2 w-2 rounded-full ${badge.dot}`} aria-hidden="true" />
            {badge.label}
            {wsStatus === "reconnecting" && lastSeq > 0 ? ` (#${lastSeq})` : ""}
          </span>

          {isAdmin && (
            <button
              type="button"
              onClick={onSimulate}
              disabled={simulating || match.status !== "LIVE"}
              className="rounded-md bg-[#009270] px-2.5 py-1 text-[11px] font-bold text-white shadow-xs transition hover:bg-[#007a5e] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009270] focus-visible:ring-offset-1 cursor-pointer"
            >
              {simulating ? "Simulating…" : "+ Simulate Ball"}
            </button>
          )}
        </div>
      </div>

      {isRecentWicket && (
        <div
          role="alert"
          className="bg-red-600 px-4 py-1.5 text-center text-xs font-extrabold uppercase tracking-wider text-white"
        >
          Wicket! {battingTeam} lose a wicket
        </div>
      )}

      {simulateError && (
        <div
          role="alert"
          className="border-b border-red-100 bg-red-50 px-4 py-1.5 text-xs text-red-700"
        >
          {simulateError}
        </div>
      )}

      <div className="px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div aria-live="polite" aria-atomic="true">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold uppercase tracking-wide text-[#007a5e]">
                {battingTeam}
              </span>
              <span className="text-xs text-slate-500">
                Innings {match.currentInnings} · vs {bowlingTeam}
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                {match.runs}/{match.wickets}
              </span>
              <span className="text-base sm:text-lg font-semibold text-slate-500 tabular-nums">
                ({match.overs} ov)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-5 text-sm">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                CRR
              </div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">
                {match.runRate.toFixed(2)}
              </div>
            </div>
            <div className="border-l border-slate-200 pl-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Ball #
              </div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">
                {lastSeq}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
          <span className="shrink-0 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            {thisOverBalls.length > 0 ? "This over" : "Prev over"}
          </span>
          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
            aria-label="Recent deliveries in current over"
          >
            {displayOverBalls.length === 0 ? (
              <span className="text-xs text-slate-400">Waiting for the first delivery…</span>
            ) : (
              displayOverBalls.map((ball) => (
                <span
                  key={ball.seq}
                  title={`Over ${ball.over}.${ball.ballInOver} — ${ball.event ?? ball.runs}`}
                  className={`inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full border px-1.5 text-xs font-extrabold tabular-nums ${getBallChipClass(ball)}`}
                >
                  {getBallShortLabel(ball)}
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
