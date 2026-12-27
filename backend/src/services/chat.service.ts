import type { ChatService } from "../routes/contracts.js";
import { prisma } from "../lib/prisma.js";
import { moderateChatMessage } from "./ai-client.js";
import { createChatRateLimiter, createRedisChatRateLimiter } from "./chat-rate-limiter.js";

export class ChatError extends Error {
  constructor(
    public readonly status: 400 | 401 | 404 | 422 | 429,
    message: string,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

const LOCAL_BLOCKED_PATTERN =
  /\b(f+u+c+k+\w*|f+u+c+h+\w*|f+u+k+\w*|f\*+k\w*|s+h+i+t+\w*|b+i+t+c+h+\w*|b+a+s+t+a+r+d+\w*|a+s+s+h+o+l+e+\w*|d+i+c+k+\w*|c+o+c+k+\w*|p+u+s+s+y+\w*|c+u+n+t+\w*|w+h+o+r+e+\w*|s+l+u+t+\w*|n+i+g+g+\w*|f+a+g+g*\w*|r+e+t+a+r+d+\w*|i+d+i+o+t+\w*|s+t+u+p+i+d+|l+o+s+e+r+|kill\s+(your\s*self|yourself|you|u|him|her|them)|kys|m+a+d+[ae]+r+c+h+o+d+\w*|b+h+[ae]+n+c+h+o+d+\w*|b+e+h+e+n+c+h+o+d+\w*|c+h+u+t+i+y+a+\w*|g+a+a*n+d+u+\w*|h+a+r+a+m+i+\w*|k+a+m+i+n+[ae]+\w*|r+a+n+d+i+\w*)\b/i;

const redisUrl = process.env["REDIS_URL"]?.trim();
const chatRateLimiter = redisUrl
  ? createRedisChatRateLimiter(redisUrl, { maxMessages: 5, windowMs: 10_000 })
  : createChatRateLimiter({ maxMessages: 5, windowMs: 10_000 });

function isForeignKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2003"
  );
}

function formatMessage(row: {
  id: string;
  matchId: string;
  userId: string | null;
  text: string;
  createdAt: Date;
  user: { name: string } | null;
}) {
  return {
    id: row.id,
    matchId: row.matchId,
    userId: row.userId,
    userName: row.user?.name ?? "Fan",
    text: row.text,
    createdAt: row.createdAt,
  };
}

export const chatService: ChatService = {
  async list(matchId, limit = 50) {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });
    if (!match) {
      throw new ChatError(404, "Match not found");
    }

    const safeLimit = Math.min(Math.max(1, limit), 100);
    const rows = await prisma.chatMessage.findMany({
      where: { matchId },
      orderBy: { createdAt: "desc" },
      take: safeLimit,
      include: { user: { select: { name: true } } },
    });

    return { messages: rows.reverse().map(formatMessage) };
  },

  async send(matchId, { userId, text }) {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });
    if (!match) {
      throw new ChatError(404, "Match not found");
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true },
    });
    if (!user) {
      throw new ChatError(401, "Authentication required");
    }

    // Enforce rate limit (5 messages per 10 seconds per user) before calling AI moderation.
    const rate = await chatRateLimiter.check(userId);
    if (!rate.allowed) {
      throw new ChatError(
        429,
        "Rate limit exceeded: max 5 messages per 10 seconds",
        Math.ceil(rate.retryAfterMs / 1000),
      );
    }

    // Fast local block before calling the AI service so obvious abuse never waits or slips through.
    if (LOCAL_BLOCKED_PATTERN.test(text)) {
      throw new ChatError(
        422,
        "You cannot send abusive words in fan chat. Please keep chat respectful.",
      );
    }

    // Run Gemini AI moderation via Python service.
    const moderation = await moderateChatMessage(text, 3_500);
    if (moderation && !moderation.allowed) {
      throw new ChatError(
        422,
        moderation.reason || "You cannot send abusive words in fan chat. Please keep chat respectful.",
      );
    }

    try {
      const row = await prisma.chatMessage.create({
        data: { matchId, userId: user.id, text },
        include: { user: { select: { name: true } } },
      });
      return { message: formatMessage(row) };
    } catch (error) {
      if (isForeignKeyError(error)) {
        throw new ChatError(404, "Match not found");
      }
      throw error;
    }
  },
};
