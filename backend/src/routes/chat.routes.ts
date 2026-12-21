import { Router } from "express";
import type { ChatService } from "./contracts.js";

export function chatRoutes(service: ChatService) {
  const router = Router();
  router.post("/matches/:id/chat", async (req, res) => {
    const text = req.body?.text;
    if (typeof text !== "string" || !text.trim()) {
      res.status(400).json({ error: "text is required" });
      return;
    }
    res.status(201).json(await service.send(req.params.id, text.trim()));
  });
  return router;
}
