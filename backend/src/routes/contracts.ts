export type Result<T = unknown> = T | Promise<T>;

export interface MatchService {
  list(): Result;
  balls(matchId: string, since: number): Result;
}

export interface PredictionService {
  create(matchId: string, input: {
    innings: number;
    over: number;
    bucket: "0–5" | "6–10" | "11+";
  }): Result;
}

export interface LeaderboardService {
  get(matchId: string): Result;
}

export interface ChatService {
  send(matchId: string, text: string): Result;
}

export interface AskService {
  ask(matchId: string, question: string): Result;
}

export interface RouteServices {
  matches: MatchService;
  predictions: PredictionService;
  leaderboard: LeaderboardService;
  chat: ChatService;
  ask: AskService;
}
