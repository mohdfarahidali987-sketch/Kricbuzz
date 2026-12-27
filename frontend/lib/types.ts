export type UserRole = "fan" | "admin";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface Match {
  id: string;
  homeTeam: string;
  awayTeam: string;
  format: string;
  venue: string;
  status: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  currentInnings: number;
  legalBalls: number;
  simulatedAt?: string | null;
}

export interface Ball {
  id?: string;
  matchId: string;
  seq: number;
  runs: number;
  extras: number;
  wicket: boolean;
  isLegal: boolean;
  innings: number;
  over: number;
  ballInOver: number;
  event?: string | null;
  commentary?: string | null;
}

export type PredictionBucket = "0-5" | "6-10" | "11+";

export interface Prediction {
  id: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: string;
  userId: string | null;
  points: number | null;
  scoredAt: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  points: number;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  text: string;
  createdAt: string;
  userName?: string;
}

export interface InningsSummary {
  id: string;
  matchId: string;
  innings: number;
  battingTeam: string;
  runs: number;
  wickets: number;
  overs: string;
  summary: string;
  highlights: string[];
  createdAt?: string;
}

export type WsStatus = "connecting" | "live" | "reconnecting" | "offline";

export function getBattingTeam(match: Match): string {
  return match.currentInnings % 2 === 1 ? match.homeTeam : match.awayTeam;
}

export function getBowlingTeam(match: Match): string {
  return match.currentInnings % 2 === 1 ? match.awayTeam : match.homeTeam;
}

export function getNextPredictionTarget(match: Match): { innings: number; over: number } {
  const currentOver = Math.floor(match.legalBalls / 6);
  if (currentOver >= 19) {
    return { innings: match.currentInnings + 1, over: 0 };
  }
  return { innings: match.currentInnings, over: currentOver + 1 };
}

export function getBallShortLabel(ball: Ball): string {
  if (ball.wicket) return "W";
  if (ball.event === "WIDE" || (!ball.isLegal && ball.extras > 0)) return "WD";
  return String(ball.runs);
}

export function getBallDescription(ball: Ball): string {
  if (ball.wicket) return "OUT! Wicket falls";
  if (ball.event === "WIDE") return "Wide ball, 1 extra";
  if (ball.runs === 6) return "SIX! Over the boundary";
  if (ball.runs === 4) return "FOUR! Racing away to the fence";
  if (ball.runs === 0) return "No run, dot ball";
  if (ball.runs === 1) return "1 run taken";
  return `${ball.runs} runs taken`;
}

export function getBallChipClass(ball: Ball): string {
  if (ball.wicket) return "bg-red-600 text-white border-red-700";
  if (ball.event === "WIDE" || (!ball.isLegal && ball.extras > 0)) {
    return "bg-amber-50 text-amber-800 border-amber-400";
  }
  if (ball.runs === 6) return "bg-amber-500 text-white border-amber-600";
  if (ball.runs === 4) return "bg-sky-600 text-white border-sky-700";
  if (ball.runs === 0) return "bg-slate-200 text-slate-700 border-slate-300";
  return "bg-emerald-50 text-emerald-800 border-emerald-200";
}

export function formatBallOver(ball: Ball): string {
  return `${ball.over}.${ball.isLegal ? ball.ballInOver : Math.max(0, ball.ballInOver - 1)}`;
}
