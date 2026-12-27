import type { InningsSummary } from "@/lib/types";

interface InningsSummaryCardProps {
  summaries: InningsSummary[];
}

export function InningsSummaryCard({ summaries }: InningsSummaryCardProps) {
  if (summaries.length === 0) return null;

  const ordered = [...summaries].sort((a, b) => b.innings - a.innings);

  return (
    <section
      aria-label="AI innings summaries"
      className="overflow-hidden rounded-lg border border-emerald-200 bg-white shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-emerald-100 bg-[#e6f5f1] px-4 py-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#005f49]">
          AI Innings Summary
        </h2>
        <span className="rounded bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-[#007a5e]">
          3 Key Highlights
        </span>
      </div>

      <div className="divide-y divide-slate-100">
        {ordered.map((item) => (
          <div key={`${item.innings}-${item.id}`} className="p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="text-sm font-extrabold text-slate-900">
                Innings {item.innings} · {item.battingTeam}
              </div>
              <div className="text-sm font-extrabold text-[#007a5e] tabular-nums">
                {item.runs}/{item.wickets}{" "}
                <span className="text-xs font-semibold text-slate-500">
                  ({item.overs} ov)
                </span>
              </div>
            </div>

            <p className="mt-1 text-xs leading-relaxed text-slate-700">{item.summary}</p>

            <ul className="mt-2.5 space-y-1.5">
              {item.highlights.slice(0, 3).map((highlight, index) => (
                <li
                  key={index}
                  className="flex items-start gap-2 rounded bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800"
                >
                  <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#009270] text-[10px] font-bold text-white tabular-nums">
                    {index + 1}
                  </span>
                  <span>{highlight}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
