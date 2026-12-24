import { existsSync } from "node:fs";

const backendEnv = new URL("../../.env", import.meta.url);
if (existsSync(backendEnv)) process.loadEnvFile(backendEnv);
