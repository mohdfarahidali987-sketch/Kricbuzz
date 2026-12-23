import express from "express";
import type { ErrorRequestHandler } from "express";
import { createRoutes } from "./routes/index.js";
import { routeServices, ServiceUnavailableError } from "./services/unavailable.js";
import "dotenv/config";

const app = express();
const port = Number(process.env["PORT"] ?? 3000);

app.use(express.json());
app.use(createRoutes(routeServices));

const handleServiceError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (error instanceof ServiceUnavailableError) {
    res.status(501).json({ error: error.message });
    return;
  }
  next(error);
};
app.use(handleServiceError);

app.listen(port, () => {
  console.log(`Krikbuzz backend running on http://localhost:${port}`);
});
