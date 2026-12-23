import type { LeaderboardService } from "../routes/contracts.js";

type LeaderboardEntry = {
  matchId: string;
  name: string;
  points: number;
};

const scores: LeaderboardEntry[] = [
  { matchId: "demo", name: "Ali", points: 30 },
  { matchId: "demo", name: "Ahmed", points: 20 },
  { matchId: "demo", name: "Sara", points: 40 }
];

export const leaderboardService: LeaderboardService = {
  get(matchId) {
    const leaderboard = scores
      .filter(score => score.matchId === matchId)
      .sort((a, b) => b.points - a.points)
      .map((score, index) => ({
        rank: index + 1,
        name: score.name,
        points: score.points
      }));

    return { leaderboard };
  }
};