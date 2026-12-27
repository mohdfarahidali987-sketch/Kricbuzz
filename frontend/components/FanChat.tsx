import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { ChatMessage } from "@/lib/types";

interface FanChatProps {
  matchId: string;
  messages: ChatMessage[];
  loading: boolean;
  loadError: string | null;
  onMessageSent: (message: ChatMessage) => void;
}

export function FanChat({
  matchId,
  messages,
  loading,
  loadError,
  onMessageSent,
}: FanChatProps) {
  const { token, user } = useAuth();
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending || !token) return;
    setSending(true);
    setError(null);
    try {
      const { message } = await api.sendChat(matchId, trimmed, token);
      onMessageSent({
        ...message,
        userName: message.userName ?? user?.name ?? "Fan",
      });
      setDraft("");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setError(
            err.message || "You cannot send abusive words in fan chat. Please keep chat respectful.",
          );
        } else if (err.status === 429) {
          setError("Slow down — max 5 messages every 10 seconds.");
        } else {
          setError(err.message);
        }
      } else {
        setError("Could not send message. Please try again.");
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Fan chat"
      className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-slate-100 bg-[#f8fafc] px-4 py-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
          Fan Chat
        </h2>
        <span className="text-[11px] text-slate-500">5 msgs / 10s</span>
      </div>

      <div ref={listRef} className="h-64 overflow-y-auto px-4 py-3 space-y-2.5 bg-white">
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-12 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : loadError ? (
          <div className="flex h-full items-center justify-center text-center">
            <p className="text-xs text-red-700">{loadError}</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-sm font-semibold text-slate-700">Join the conversation</p>
            <p className="mt-1 max-w-[240px] text-xs text-slate-500">
              React to boundaries, wickets, and close overs with fellow fans.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = user && msg.userName === user.name;
            return (
              <div
                key={msg.id}
                className={`rounded-md border px-3 py-2 text-sm ${
                  isMe
                    ? "border-emerald-200 bg-[#e6f5f1]/60"
                    : "border-slate-100 bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="font-bold text-[#007a5e]">{msg.userName ?? "Fan"}</span>
                  <time dateTime={msg.createdAt}>
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </div>
                <p className="mt-0.5 text-slate-800 break-words">{msg.text}</p>
              </div>
            );
          })
        )}
      </div>

      {!user ? (
        <div className="border-t border-slate-100 bg-[#f8fafc] px-4 py-3 text-center">
          <p className="text-xs text-slate-600">
            <Link
              href={`/login?next=${encodeURIComponent(router.asPath)}`}
              className="font-bold text-[#007a5e] hover:underline"
            >
              Log in
            </Link>{" "}
            to join the live fan chat.
          </p>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="border-t border-slate-100 bg-[#f8fafc] p-3">
          {error && (
            <div
              role="alert"
              className="mb-2 flex items-start justify-between gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 shadow-2xs"
            >
              <span>⚠ {error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Dismiss warning"
                className="shrink-0 text-red-600 hover:text-red-900 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}
          <div className="flex gap-2">
            <label htmlFor="fan-chat-input" className="sr-only">
              Chat message
            </label>
            <input
              id="fan-chat-input"
              type="text"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Say something about the match…"
              maxLength={500}
              className={`min-w-0 flex-1 rounded-md border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                error
                  ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                  : "border-slate-300 focus:border-[#009270] focus:ring-[#009270]/25"
              }`}
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="shrink-0 rounded-md bg-[#009270] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#007a5e] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009270] cursor-pointer"
            >
              {sending ? "…" : "Send"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
