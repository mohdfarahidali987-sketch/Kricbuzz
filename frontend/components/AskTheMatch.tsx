import { useState, type FormEvent } from "react";
import { ApiError, api } from "@/lib/api";

interface QaEntry {
  id: string;
  question: string;
  answer: string;
}

const SUGGESTIONS = [
  "What is the score?",
  "What is the current run rate?",
  "How many overs are completed?",
  "Who is the top scorer?",
];

interface AskTheMatchProps {
  matchId: string;
}

export function AskTheMatch({ matchId }: AskTheMatchProps) {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<QaEntry[]>([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || asking) return;
    setAsking(true);
    setError(null);
    try {
      const { answer } = await api.askMatch(matchId, trimmed);
      setHistory((prev) => [
        { id: `${Date.now()}`, question: trimmed, answer },
        ...prev,
      ]);
      setQuestion("");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not get an answer right now. Please try again.",
      );
    } finally {
      setAsking(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitQuestion(question);
  };

  return (
    <section
      aria-label="Ask the match"
      className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-slate-100 bg-[#f8fafc] px-4 py-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
          Ask the Match
        </h2>
        <span className="rounded bg-[#e6f5f1] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#007a5e]">
          Live Data Q&amp;A
        </span>
      </div>

      <div className="p-4">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <label htmlFor="ask-match-input" className="sr-only">
            Ask a question about this match
          </label>
          <input
            id="ask-match-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about score, run rate, overs…"
            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#009270] focus:outline-none focus:ring-2 focus:ring-[#009270]/25"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            className="shrink-0 rounded-md bg-[#009270] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#007a5e] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009270] cursor-pointer"
          >
            {asking ? "Asking…" : "Ask"}
          </button>
        </form>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((item) => (
            <button
              key={item}
              type="button"
              disabled={asking}
              onClick={() => void submitQuestion(item)}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-[#009270] hover:bg-[#e6f5f1] hover:text-[#005f49] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009270] cursor-pointer"
            >
              {item}
            </button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        <div className="mt-4 space-y-2.5">
          {history.length === 0 ? (
            <p className="text-xs text-slate-400">
              Answers come strictly from stored match data — nothing invented.
            </p>
          ) : (
            history.map((entry) => (
              <div
                key={entry.id}
                className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm"
              >
                <p className="text-xs font-semibold text-slate-500">{entry.question}</p>
                <p className="mt-1 font-medium text-slate-900">{entry.answer}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
