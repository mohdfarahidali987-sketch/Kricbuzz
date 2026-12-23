import { Router } from "express";
import type { AuthService } from "./contracts.js";

export function authRoutes(service: AuthService) {
  const router = Router();

  // POST /signup
  router.post("/signup", async (req, res, next) => {
    try {
      const { email, password, name } = req.body ?? {};

      if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        typeof name !== "string" ||
        !email.trim() ||
        password.length < 8 ||
        !name.trim()
      ) {
        res.status(400).json({
          error: "Valid email, password (minimum 8 characters) and name are required",
        });
        return;
      }

      const result = await service.signup({
        email: email.trim().toLowerCase(),
        password,
        name: name.trim(),
      });

      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  // POST /login
  router.post("/login", async (req, res, next) => {
    try {
      const { email, password } = req.body ?? {};

      if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        !email.trim() ||
        !password
      ) {
        res.status(400).json({
          error: "Email and password are required",
        });
        return;
      }

      const result = await service.login({
        email: email.trim().toLowerCase(),
        password,
      });

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}