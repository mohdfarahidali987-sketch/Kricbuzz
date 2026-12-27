import { expect, test } from "@jest/globals";
import express from "express";
import { createServer } from "node:http";
import { createCorsMiddleware } from "../src/middleware/cors.js";

test("CORS middleware handles preflight OPTIONS and allowed origins", async () => {
  const app = express();
  app.use(createCorsMiddleware("https://krikbuzz.vercel.app,http://localhost:3001"));
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected TCP address");

  try {
    const base = `http://127.0.0.1:${address.port}/api/health`;

    const preflight = await fetch(base, {
      method: "OPTIONS",
      headers: {
        Origin: "https://krikbuzz.vercel.app",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type,Authorization",
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("https://krikbuzz.vercel.app");
    expect(preflight.headers.get("access-control-allow-headers")).toContain("Authorization");

    const disallowed = await fetch(base, {
      headers: { Origin: "https://evil.example.com" },
    });
    expect(disallowed.status).toBe(200);
    expect(disallowed.headers.get("access-control-allow-origin")).toBeNull();
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
