import type { AskService } from "../routes/contracts.js";
import { prisma } from "../lib/prisma.js";
import { askMatchAI } from "./ai-client.js";

export const askService: AskService = {
  async ask(matchId, question) {
    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) return "Match not found";

    // Prefer the Python Gemini AI service grounded in PostgreSQL data.
    const aiAnswer = await askMatchAI(matchId, question);
    if (aiAnswer) return aiAnswer;

    // Fallback when the AI service is offline — exact DB facts only.
    const text = question.toLowerCase();
    if (/\bscore\b/.test(text)) {
      const battingTeam = match.currentInnings % 2 === 1 ? match.homeTeam : match.awayTeam;
      return `${battingTeam} are ${match.runs}/${match.wickets} in ${match.overs} overs.`;
    }
    if (text.includes("run rate")) return `Current run rate is ${match.runRate}.`;
    if (text.includes("overs")) return `Current overs are ${match.overs}.`;
    return "This question cannot be answered from the available data.";
  },
};
