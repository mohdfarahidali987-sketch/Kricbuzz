const DEFAULT_AI_SERVICE_URL = "http://localhost:8000";

function getAiServiceUrl(): string {
  return (process.env["AI_SERVICE_URL"] ?? DEFAULT_AI_SERVICE_URL).replace(/\/$/, "");
}

export async function requestBallCommentary(
  matchId: string,
  seq: number,
  timeoutMs = 10_000,
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${getAiServiceUrl()}/commentary`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ match_id: matchId, seq }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { commentary?: unknown };
    return typeof data.commentary === "string" && data.commentary.trim()
      ? data.commentary.trim()
      : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function askMatchAI(
  matchId: string,
  question: string,
  timeoutMs = 12_000,
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${getAiServiceUrl()}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ match_id: matchId, question }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { answer?: unknown };
    return typeof data.answer === "string" && data.answer.trim()
      ? data.answer.trim()
      : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function moderateChatMessage(
  text: string,
  timeoutMs = 6_000,
): Promise<{ allowed: boolean; reason: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${getAiServiceUrl()}/moderate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { allowed?: unknown; reason?: unknown };
    if (typeof data.allowed !== "boolean") return null;
    return {
      allowed: data.allowed,
      reason: typeof data.reason === "string" ? data.reason : "",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function requestInningsSummary(
  matchId: string,
  innings: number,
  timeoutMs = 15_000,
): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${getAiServiceUrl()}/innings-summary`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ match_id: matchId, innings }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { summary?: unknown };
    return data.summary ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
