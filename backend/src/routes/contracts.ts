import type { Bucket } from "../domain/prediction.js";

export type Result<T = unknown> = T | Promise<T>;


export type UserRole = "fan" | "admin";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthService {
  signup(input: {
    email: string;
    password: string;
    name: string;
  }): Promise<{
    token: string;
    user: AuthUser;
  }>;

  login(input: {
    email: string;
    password: string;
  }): Promise<{
    token: string;
    user: AuthUser;
  }>;
}

export interface CreateMatchInput {
  homeTeam: string;
  awayTeam: string;
  format: string;
  venue: string;
  status?: string;
  runs?: number;
  wickets?: number;
  overs?: string;
  runRate?: number;
}

export interface MatchService {
  list(): Result;
  balls(matchId: string, since: number): Result;
  create(input: CreateMatchInput): Result;
  summaries?(matchId: string): Result;
}

export interface PredictionService {
  create(matchId: string, input: {
    userId: string;
    innings: number;
    over: number;
    bucket: Bucket;
  }): Result;
  list?(matchId: string, userId: string): Result;
}

export interface LeaderboardService {
  get(matchId: string): Result;
}

export interface ChatService {
  send(matchId: string, input: { userId: string; text: string }): Result<{ message: unknown }>;
  list?(matchId: string, limit?: number): Result<{ messages: unknown[] }>;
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
  auth: AuthService;

}
