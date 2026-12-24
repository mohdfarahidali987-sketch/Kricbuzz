import type { LeaderboardService } from "../routes/contracts.js";
import { prisma } from "../lib/prisma.js";

export const leaderboardService: LeaderboardService = {
  async get(matchId) {
    const totals = await prisma.prediction.groupBy({
      by: ["userId"],
      where: { matchId, userId: { not: null }, scoredAt: { not: null } },
      _sum: { points: true },
    });
    const ids = totals.flatMap((total) => total.userId ? [total.userId] : []);
    const users = await prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    const names = new Map(users.map((user) => [user.id, user.name]));
    const entries = totals.flatMap((total) => {
      const name = total.userId ? names.get(total.userId) : undefined;
      return name === undefined ? [] : [{ id: total.userId!, name, points: total._sum.points ?? 0 }];
    });
    entries.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    return {
      leaderboard: entries.map((entry, index) => ({
        rank: index + 1, name: entry.name, points: entry.points,
      })),
    };
  },
};
