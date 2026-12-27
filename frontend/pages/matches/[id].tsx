import Link from "next/link";
import { useRouter } from "next/router";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AskTheMatch } from "@/components/AskTheMatch";
import { BallFeed } from "@/components/BallFeed";
import { FanChat } from "@/components/FanChat";
import { InningsSummaryCard } from "@/components/InningsSummaryCard";
import { Layout } from "@/components/Layout";
import { Leaderboard } from "@/components/Leaderboard";
import { PredictionCard } from "@/components/PredictionCard";
import { Scoreboard } from "@/components/Scoreboard";
import { ApiError, api, getWebSocketUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { Ball, ChatMessage, InningsSummary, LeaderboardEntry, Match, Prediction, WsStatus } from "@/lib/types";

type MobileTab = "feed" | "predict" | "chat" | "ask" | "board";

const MOBILE_TABS: Array<{ id: MobileTab; label: string }> = [
  { id: "feed", label: "Feed" },
  { id: "predict", label: "Predict" },
  { id: "chat", label: "Chat" },
  { id: "ask", label: "Ask" },
  { id: "board", label: "Board" },
];

export default function MatchDetailPage() {
  const router = useRouter();
  const { user, token } = useAuth();
  const matchId = typeof router.query.id === "string" ? router.query.id : "";

  const [match, setMatch] = useState<Match | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [summaries, setSummaries] = useState<InningsSummary[]>([]);

  const [loadingMatch, setLoadingMatch] = useState(true);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(true);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [loadingPredictions, setLoadingPredictions] = useState(false);
  const [loadingChat, setLoadingChat] = useState(true);
  const [chatError, setChatError] = useState<string | null>(null);

  const [wsStatus, setWsStatus] = useState<WsStatus>("connecting");
  const [latestSeq, setLatestSeq] = useState<number | null>(null);
  const [lastWicketSeq, setLastWicketSeq] = useState<number | null>(null);

  const [simulating, setSimulating] = useState(false);
  const [simulateError, setSimulateError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MobileTab>("feed");
  const [desktopSideTab, setDesktopSideTab] = useState<"chat" | "board">("chat");

  const lastSeqRef = useRef(0);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshMatch = useCallback(async (id: string) => {
    const data = await api.listMatches();
    const found = data.matches.find((item) => item.id === id) ?? null;
    setMatch(found);
    return found;
  }, []);

  const refreshLeaderboard = useCallback(async (id: string) => {
    setLeaderboardError(null);
    try {
      const data = await api.getLeaderboard(id);
      setLeaderboard(data.leaderboard);
    } catch {
      setLeaderboardError("Could not load leaderboard.");
    } finally {
      setLoadingLeaderboard(false);
    }
  }, []);

  const refreshPredictions = useCallback(
    async (id: string) => {
      if (!token) {
        setPredictions([]);
        return;
      }
      setLoadingPredictions(true);
      try {
        const data = await api.getPredictions(id, token);
        setPredictions(data.predictions);
      } catch {
        // Keep existing state if transient error
      } finally {
        setLoadingPredictions(false);
      }
    },
    [token],
  );

  const refreshChat = useCallback(async (id: string) => {
    setChatError(null);
    try {
      const data = await api.getChatMessages(id);
      setChatMessages(data.messages);
    } catch {
      setChatError("Could not load chat history.");
    } finally {
      setLoadingChat(false);
    }
  }, []);

  const appendChatMessage = useCallback((incoming: ChatMessage) => {
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === incoming.id)) return prev;
      return [...prev, incoming];
    });
  }, []);

  const upsertSummary = useCallback((incoming: InningsSummary) => {
    setSummaries((prev) => {
      const rest = prev.filter((item) => item.innings !== incoming.innings);
      return [...rest, incoming].sort((a, b) => a.innings - b.innings);
    });
  }, []);

  // Initial load for match + balls + leaderboard + chat
  useEffect(() => {
    if (!matchId) return;
    let cancelled = false;
    lastSeqRef.current = 0;

    async function load() {
      setLoadingMatch(true);
      setMatchError(null);
      setLoadingLeaderboard(true);
      setLoadingChat(true);
      try {
        const [matchResult, ballsResult, summariesResult] = await Promise.all([
          api.listMatches(),
          api.getBalls(matchId, 0),
          api.getInningsSummaries(matchId).catch(() => ({ summaries: [] })),
        ]);
        if (cancelled) return;
        const found = matchResult.matches.find((item) => item.id === matchId);
        if (!found) {
          setMatchError(`Match "${matchId}" was not found.`);
          setMatch(null);
          return;
        }
        setMatch(found);
        setBalls(ballsResult.balls);
        setSummaries(summariesResult.summaries);
        const maxSeq = ballsResult.balls.reduce((max, b) => Math.max(max, b.seq), 0);
        lastSeqRef.current = maxSeq;
        setLatestSeq(maxSeq > 0 ? maxSeq : null);
      } catch {
        if (!cancelled) {
          setMatchError("Unable to load match data. Make sure the backend is running.");
        }
      } finally {
        if (!cancelled) setLoadingMatch(false);
      }
      if (!cancelled) {
        void refreshLeaderboard(matchId);
        void refreshChat(matchId);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [matchId, refreshLeaderboard, refreshChat]);

  // Load authenticated user's predictions
  useEffect(() => {
    if (!matchId) return;
    void refreshPredictions(matchId);
  }, [matchId, refreshPredictions]);

  const hasMatch = match !== null;

  // WebSocket live feed with automatic reconnect & catch-up using lastSeqRef
  useEffect(() => {
    if (!matchId || loadingMatch || !hasMatch) return;

    let disposed = false;
    let socket: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const scheduleSync = (refreshScores: boolean) => {
      if (syncTimerRef.current) return;
      syncTimerRef.current = setTimeout(() => {
        syncTimerRef.current = null;
        void refreshMatch(matchId);
        if (refreshScores) {
          void refreshLeaderboard(matchId);
          void refreshPredictions(matchId);
        }
      }, 150);
    };

    const connect = () => {
      if (disposed) return;
      setWsStatus(attempt === 0 ? "connecting" : "reconnecting");
      const ws = new WebSocket(getWebSocketUrl(matchId, lastSeqRef.current));
      socket = ws;

      ws.onopen = () => {
        if (disposed) return;
        attempt = 0;
        setWsStatus("live");
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        try {
          const payload = JSON.parse(String(event.data)) as Partial<Ball> & {
            type?: string;
            commentary?: string;
            message?: ChatMessage;
            summary?: InningsSummary;
          };

          if (payload.type === "chat" && payload.message && typeof payload.message.id === "string") {
            appendChatMessage(payload.message);
            return;
          }

          if (
            payload.type === "innings_summary" &&
            payload.summary &&
            typeof payload.summary.innings === "number"
          ) {
            upsertSummary(payload.summary);
            return;
          }

          if (
            payload.type === "commentary" &&
            typeof payload.seq === "number" &&
            typeof payload.commentary === "string"
          ) {
            const targetSeq = payload.seq;
            const text = payload.commentary;
            setBalls((prev) =>
              prev.map((ball) =>
                ball.seq === targetSeq ? { ...ball, commentary: text } : ball,
              ),
            );
            return;
          }

          if (payload.type !== "ball" || typeof payload.seq !== "number") return;
          const incoming = payload as Ball;

          if (incoming.seq <= lastSeqRef.current) return;
          lastSeqRef.current = incoming.seq;
          setLatestSeq(incoming.seq);
          if (incoming.wicket) setLastWicketSeq(incoming.seq);

          setBalls((prev) => {
            if (prev.some((b) => b.seq === incoming.seq)) return prev;
            return [...prev, incoming].sort((a, b) => a.seq - b.seq);
          });

          const overComplete = incoming.isLegal && incoming.ballInOver === 6;
          scheduleSync(overComplete || incoming.wicket);
        } catch {
          // Ignore malformed WS frame
        }
      };

      ws.onerror = () => {
        ws.close();
      };

      ws.onclose = () => {
        if (disposed) return;
        attempt += 1;
        setWsStatus(attempt > 5 ? "offline" : "reconnecting");
        const delay = Math.min(5000, 500 * 2 ** Math.min(attempt - 1, 3));
        retryTimer = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      socket?.close();
    };
  }, [matchId, loadingMatch, hasMatch, refreshMatch, refreshLeaderboard, refreshPredictions, appendChatMessage, upsertSummary]);

  const handleSimulate = async () => {
    if (!token || !matchId) return;
    setSimulating(true);
    setSimulateError(null);
    try {
      await api.simulateBall(matchId, token);
      await refreshMatch(matchId);
    } catch (err) {
      setSimulateError(
        err instanceof ApiError ? err.message : "Could not simulate delivery.",
      );
    } finally {
      setSimulating(false);
    }
  };

  const handleMobileTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const next = MOBILE_TABS[(index + delta + MOBILE_TABS.length) % MOBILE_TABS.length];
    if (next) setActiveTab(next.id);
  };

  const title = match
    ? `${match.homeTeam} vs ${match.awayTeam} — Krikbuzz Live`
    : "Live Match — Krikbuzz Live";

  return (
    <Layout title={title}>
      <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
        <Link href="/" className="font-semibold text-[#007a5e] hover:underline">
          ← All matches
        </Link>
        {lastSeqRef.current > 0 && (
          <span className="tabular-nums">Synced through ball #{lastSeqRef.current}</span>
        )}
      </div>

      {loadingMatch ? (
        <div className="space-y-4">
          <div className="h-36 animate-pulse rounded-lg border border-slate-200 bg-white" />
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="h-96 animate-pulse rounded-lg border border-slate-200 bg-white lg:col-span-7" />
            <div className="h-96 animate-pulse rounded-lg border border-slate-200 bg-white lg:col-span-5" />
          </div>
        </div>
      ) : matchError || !match ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-white p-8 text-center shadow-xs"
        >
          <p className="text-sm font-semibold text-red-700">
            {matchError ?? "Match not found."}
          </p>
          <Link
            href="/"
            className="mt-4 inline-block rounded-md bg-[#009270] px-4 py-2 text-xs font-bold text-white hover:bg-[#007a5e]"
          >
            Back to Matches
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <Scoreboard
            match={match}
            balls={balls}
            wsStatus={wsStatus}
            lastSeq={lastSeqRef.current}
            isAdmin={user?.role === "admin"}
            simulating={simulating}
            simulateError={simulateError}
            lastWicketSeq={lastWicketSeq}
            onSimulate={() => void handleSimulate()}
          />

          {/* Mobile Tab Bar */}
          <div
            role="tablist"
            aria-label="Match sections"
            className="flex gap-1 overflow-x-auto no-scrollbar rounded-lg border border-slate-200 bg-white p-1 shadow-xs lg:hidden"
          >
            {MOBILE_TABS.map((tab, index) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`panel-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleMobileTabKeyDown(e, index)}
                  className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009270] cursor-pointer ${
                    selected
                      ? "bg-[#009270] text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Mobile Panels */}
          <div className="lg:hidden">
            {activeTab === "feed" && (
              <div id="panel-feed" role="tabpanel" aria-labelledby="tab-feed" className="space-y-4">
                <InningsSummaryCard summaries={summaries} />
                <BallFeed balls={balls} loading={false} latestSeq={latestSeq} />
              </div>
            )}
            {activeTab === "predict" && (
              <div id="panel-predict" role="tabpanel" aria-labelledby="tab-predict">
                <PredictionCard
                  match={match}
                  predictions={predictions}
                  loading={loadingPredictions}
                  onCreated={(prediction) =>
                    setPredictions((prev) => [...prev, prediction])
                  }
                />
              </div>
            )}
            {activeTab === "chat" && (
              <div id="panel-chat" role="tabpanel" aria-labelledby="tab-chat">
                <FanChat
                  matchId={match.id}
                  messages={chatMessages}
                  loading={loadingChat}
                  loadError={chatError}
                  onMessageSent={appendChatMessage}
                />
              </div>
            )}
            {activeTab === "ask" && (
              <div id="panel-ask" role="tabpanel" aria-labelledby="tab-ask">
                <AskTheMatch matchId={match.id} />
              </div>
            )}
            {activeTab === "board" && (
              <div id="panel-board" role="tabpanel" aria-labelledby="tab-board">
                <Leaderboard
                  entries={leaderboard}
                  loading={loadingLeaderboard}
                  error={leaderboardError}
                  onRefresh={() => void refreshLeaderboard(match.id)}
                />
              </div>
            )}
          </div>

          {/* Desktop 2-Column Broadcast Layout */}
          <div className="hidden gap-4 lg:grid lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <InningsSummaryCard summaries={summaries} />
              <BallFeed balls={balls} loading={false} latestSeq={latestSeq} />
              <AskTheMatch matchId={match.id} />
            </div>

            <div className="space-y-4 lg:col-span-5">
              <PredictionCard
                match={match}
                predictions={predictions}
                loading={loadingPredictions}
                onCreated={(prediction) =>
                  setPredictions((prev) => [...prev, prediction])
                }
              />

              <div className="flex gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => setDesktopSideTab("chat")}
                  className={`flex-1 rounded-md py-1.5 text-xs font-bold transition cursor-pointer ${
                    desktopSideTab === "chat"
                      ? "bg-[#009270] text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Fan Chat
                </button>
                <button
                  type="button"
                  onClick={() => setDesktopSideTab("board")}
                  className={`flex-1 rounded-md py-1.5 text-xs font-bold transition cursor-pointer ${
                    desktopSideTab === "board"
                      ? "bg-[#009270] text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Leaderboard
                </button>
              </div>

              {desktopSideTab === "chat" ? (
                <FanChat
                  matchId={match.id}
                  messages={chatMessages}
                  loading={loadingChat}
                  loadError={chatError}
                  onMessageSent={appendChatMessage}
                />
              ) : (
                <Leaderboard
                  entries={leaderboard}
                  loading={loadingLeaderboard}
                  error={leaderboardError}
                  onRefresh={() => void refreshLeaderboard(match.id)}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
