import { Router } from "express";
import type { AskService } from "./contracts.js";

export function askRoutes(service: AskService) {
  const router = Router();
  router.post("/matches/:id/ask", async (req, res) => {
    const question = req.body?.question;
    if (typeof question !== "string" || !question.trim()) {
      res.status(400).json({ error: "question is required" });
      return;
    }
    res.json({ 
      answer: await service.ask(req.params.id, question.trim()) });
  });
  return router;
}
