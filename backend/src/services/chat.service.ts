import type { ChatService } from "../routes/contracts.js";
import { prisma } from "../lib/prisma.js";

export const chatService: ChatService = {
  async send(matchId, text) {
    const message = await prisma.chatMessage.create({ data: { matchId, text } });
    return { message };
  },
};
