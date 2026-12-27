import type {
  AuthResponse,
  Ball,
  ChatMessage,
  InningsSummary,
  LeaderboardEntry,
  Match,
  Prediction,
  PredictionBucket,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const { token, headers, ...rest } = options;
  const response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: {
      ...(rest.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `Request failed (${response.status})`;
    throw new ApiError(response.status, message);
  }
  if (!data || typeof data !== "object") {
    throw new ApiError(response.status, "Unexpected non-JSON response from API");
  }
  return data as T;
}

export function getWebSocketUrl(matchId: string, since: number): string {
  const configured = process.env.NEXT_PUBLIC_WS_URL;
  if (configured) {
    const base = configured.replace(/\/$/, "");
    return `${base}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
  }
  if (typeof window !== "undefined") {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.hostname;
    return `${protocol}//${host}:3000/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
  }
  return `ws://localhost:3000/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
}

export const api = {
  signup(input: { name: string; email: string; password: string }) {
    return request<AuthResponse>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  login(input: { email: string; password: string }) {
    return request<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  listMatches() {
    return request<{ matches: Match[] }>("/api/matches");
  },

  getBalls(matchId: string, since = 0) {
    return request<{ balls: Ball[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`,
    );
  },

  getInningsSummaries(matchId: string) {
    return request<{ summaries: InningsSummary[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/summaries`,
    );
  },

  getLeaderboard(matchId: string) {
    return request<{ leaderboard: LeaderboardEntry[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
    );
  },

  getPredictions(matchId: string, token: string) {
    return request<{ predictions: Prediction[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      { token },
    );
  },

  createPrediction(
    matchId: string,
    input: { innings: number; over: number; bucket: PredictionBucket },
    token: string,
  ) {
    return request<{ prediction: Prediction }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      {
        method: "POST",
        body: JSON.stringify(input),
        token,
      },
    );
  },

  getChatMessages(matchId: string, limit = 50) {
    return request<{ messages: ChatMessage[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat?limit=${limit}`,
    );
  },

  sendChat(matchId: string, text: string, token: string) {
    return request<{ message: ChatMessage }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
      {
        method: "POST",
        body: JSON.stringify({ text }),
        token,
      },
    );
  },

  askMatch(matchId: string, question: string) {
    return request<{ answer: string }>(
      `/api/matches/${encodeURIComponent(matchId)}/ask`,
      {
        method: "POST",
        body: JSON.stringify({ question }),
      },
    );
  },

  simulateBall(matchId: string, token: string) {
    return request<{ ball: Ball }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      {
        method: "POST",
        token,
      },
    );
  },
};
