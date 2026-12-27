import type { RequestHandler } from "express";

export function createCorsMiddleware(allowedOriginsRaw = process.env["CORS_ORIGIN"] ?? "*"): RequestHandler {
  const allowed = allowedOriginsRaw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const allowAll = allowed.length === 0 || allowed.includes("*");

  return (req, res, next) => {
    const requestOrigin = req.headers.origin;

    if (allowAll) {
      res.setHeader("Access-Control-Allow-Origin", "*");
    } else if (requestOrigin && allowed.includes(requestOrigin)) {
      res.setHeader("Access-Control-Allow-Origin", requestOrigin);
      res.setHeader("Vary", "Origin");
    }

    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
    res.setHeader("Access-Control-Max-Age", "86400");

    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }

    next();
  };
}
