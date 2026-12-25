import type { Request, Response, NextFunction, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma.js";
import type { UserRole } from "../routes/contracts.js";

export function authenticateToken(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const header = req.headers.authorization;

  const token = header?.startsWith("Bearer ")
    ? header.slice(7).trim()
    : undefined;

  if (!token) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const secret = process.env["JWT_SECRET"];
  if (!secret) {
    next(new Error("JWT_SECRET is missing"));
    return;
  }

  try {
    const payload = jwt.verify(token, secret);

    if (typeof payload === "string" || typeof payload.sub !== "string" || !payload.sub) {
      res.status(401).json({ error: "Invalid token" });
      return;
    }

    res.locals.userId = payload.sub;
    if (payload.role === "fan" || payload.role === "admin") {
      res.locals.userRole = payload.role;
    }
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

export function createRequireAdmin(
  lookupRole: (userId: string) => Promise<UserRole | null>,
): RequestHandler {
  return async (_req, res, next) => {
    const userId = res.locals.userId;
    if (typeof userId !== "string" || !userId) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }

    try {
      const role = await lookupRole(userId);
      if (role === null) {
        res.status(401).json({ error: "Authentication required" });
        return;
      }
      if (role !== "admin") {
        res.status(403).json({ error: "Admin access required" });
        return;
      }
      res.locals.userRole = role;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export const requireAdmin = createRequireAdmin(async (userId) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return user?.role ?? null;
});
