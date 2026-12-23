import { existsSync } from "node:fs";
import { PrismaClient } from "../../../db/generated/prisma/index.js";

const envFile = new URL("../../../db/.env", import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const prisma = new PrismaClient();
