import { Router, type RequestHandler } from "express";
import type { ChatService } from "./contracts.js";
import { ChatError } from "../services/chat.service.js";

export type ChatRouteOptions = {
  authenticate?: RequestHandler;
  onMessage?: (matchId: string, message: unknown) => void;
};

export function chatRoutes(service: ChatService, options: ChatRouteOptions = {}) {
  const router = Router();
  const guards: RequestHandler[] = options.authenticate ? [options.authenticate] : [];

  router.get("/matches/:id/chat", async (req, res) => {
    const rawLimit = req.query["limit"];
    const limit = rawLimit === undefined ? 50 : Number(rawLimit);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      res.status(400).json({ error: "limit must be an integer between 1 and 100" });
      return;
    }
    if (!service.list) {
      res.status(501).json({ error: "Listing chat messages is not available" });
      return;
    }
    try {
      res.json(await service.list(String(req.params.id), limit));
    } catch (error) {
      if (error instanceof ChatError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      throw error;
    }
  });

  router.post("/matches/:id/chat", ...guards, async (req, res) => {
    const userId = res.locals.userId;
    if (typeof userId !== "string" || !userId.trim()) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }

    const text = req.body?.text;
    if (typeof text !== "string" || !text.trim()) {
      res.status(400).json({ error: "text is required" });
      return;
    }
    const trimmed = text.trim();
    if (trimmed.length > 500) {
      res.status(400).json({ error: "text must be 500 characters or fewer" });
      return;
    }

    const matchId = String(req.params.id);
    try {
      const result = await service.send(matchId, { userId, text: trimmed });
      options.onMessage?.(matchId, result.message);
      res.status(201).json(result);
    } catch (error) {
      if (error instanceof ChatError) {
        if (error.retryAfterSeconds !== undefined) {
          res.setHeader("Retry-After", String(error.retryAfterSeconds));
        }
        res.status(error.status).json({ error: error.message });
        return;
      }
      throw error;
    }
  });

  return router;
}
