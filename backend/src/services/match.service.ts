import type { MatchService } from "../routes/contracts.js";
import { prisma } from "../lib/prisma.js";

export const matchService: MatchService = {
  async create(input) {
    const match = await prisma.match.create({ data: input });
    return { match };
  },

  async list() {
    const matches = await prisma.match.findMany({ orderBy: { id: "asc" } });
    return { matches };
  },

  async balls(matchId, since) {
    const balls = await prisma.ball.findMany({
      where: { matchId, seq: { gt: since } },
      orderBy: { seq: "asc" },
    });
    return { balls };
  },

  async summaries(matchId) {
    const summaries = await prisma.inningsSummary.findMany({
      where: { matchId },
      orderBy: { innings: "asc" },
    });
    return { summaries };
  },
};
