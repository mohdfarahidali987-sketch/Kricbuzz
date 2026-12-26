import type { ChatService } from "../routes/contracts.js";
import { prisma } from "../lib/prisma.js";

export class ChatError extends Error {
  constructor(public readonly status: 400 | 401 | 404 | 422 | 429, message: string) {
    super(message);
  }
}

function isForeignKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2003"
  );
}

export const chatService: ChatService = {
  async send(matchId, text) {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });
    if (!match) {
      throw new ChatError(404, "Match not found");
    }

    try {
      const message = await prisma.chatMessage.create({ data: { matchId, text } });
      return { message };
    } catch (error) {
      if (isForeignKeyError(error)) {
        throw new ChatError(404, "Match not found");
      }
      throw error;
    }
  },
};
