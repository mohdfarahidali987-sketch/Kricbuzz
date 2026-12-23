import type { ChatService } from "../routes/contracts.js";

type ChatMessage = {
  id: number;
  matchId: string;
  text: string;
  createdAt: string;
};

const messages: ChatMessage[] = [];

export const chatService: ChatService = {
  send(matchId, text) {
    const message = {
      id: messages.length + 1,
      matchId,
      text,
      createdAt: new Date().toISOString()
    };

    messages.push(message);

    return { message };
  }
};