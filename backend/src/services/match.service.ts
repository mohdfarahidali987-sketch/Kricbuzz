import type { MatchService } from "../routes/contracts.js";

 export const matches = [
  {
    id: "demo",
    homeTeam: "India",
    awayTeam: "Australia",
    format: "T20",
    venue: "Melbourne",
    status: "LIVE",
    runs: 14,
    wickets: 0,
    overs: "1.0",
    runRate: 14
  }
];

const balls = [
  { seq: 1, runs: 1 },
  { seq: 2, runs: 0 },
  { seq: 3, runs: 4 },
  { seq: 4, runs: 1 },
  { seq: 5, runs: 2 },
  { seq: 6, runs: 6 }
];

export const matchService: MatchService = {
  list() {
    return { matches };
  },

  balls(id, since) {
    if (id !== "demo") {
      return { balls: [] };
    }

    return {
      balls: balls.filter(ball => ball.seq > since)
    };
  }
};