import fs from "fs";
import path from "path";
import { GoogleGenAI, ThinkingLevel, type Schema } from "@google/genai";

const CACHE_DIR = path.resolve(process.cwd(), ".cache");
const QUOTA_FILE = path.join(CACHE_DIR, "gemini-quota.json");

interface QuotaState {
  blockedUntil: Record<string, number>;
}

const MODEL_CANDIDATES: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
  { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW },
  { model: "gemini-3.1-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL },
];

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;
let quotaState: QuotaState | null = null;
const warnedCooldownKeys = new Set<string>();

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedClient;
}

function loadQuotaState(): QuotaState {
  if (quotaState) return quotaState;
  try {
    if (fs.existsSync(QUOTA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(QUOTA_FILE, "utf8")) as QuotaState;
      if (parsed && typeof parsed.blockedUntil === "object" && parsed.blockedUntil !== null) {
        quotaState = { blockedUntil: { ...parsed.blockedUntil } };
        return quotaState;
      }
    }
  } catch {
    // ignore corrupt quota cache
  }
  quotaState = { blockedUntil: {} };
  return quotaState;
}

function saveQuotaState(): void {
  if (!quotaState) return;
  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
    fs.writeFileSync(QUOTA_FILE, JSON.stringify(quotaState), "utf8");
  } catch {
    // ignore write failure
  }
}

function isRateLimitError(message: string): boolean {
  return (
    message.includes("429") ||
    message.includes("RESOURCE_EXHAUSTED") ||
    message.toLowerCase().includes("quota") ||
    message.toLowerCase().includes("rate limit")
  );
}

function parseRetryDelayMs(message: string): number {
  const retryFieldMatch = message.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (retryFieldMatch?.[1]) {
    const secs = Number(retryFieldMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(24 * 60 * 60 * 1000, Math.max(60_000, Math.ceil(secs * 1000)));
    }
  }

  const hmsMatch = message.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(\d+(?:\.\d+)?)s/i);
  if (hmsMatch) {
    const h = Number(hmsMatch[1] || 0);
    const m = Number(hmsMatch[2] || 0);
    const s = Number(hmsMatch[3] || 0);
    const totalMs = ((h * 3600) + (m * 60) + s) * 1000;
    if (totalMs > 0) {
      return Math.min(24 * 60 * 60 * 1000, Math.max(60_000, Math.ceil(totalMs)));
    }
  }

  if (message.includes("PerDay") || message.includes("per day")) {
    return 6 * 60 * 60 * 1000;
  }
  return 5 * 60 * 1000;
}

export function isAllGeminiModelsBlocked(): boolean {
  const state = loadQuotaState();
  const now = Date.now();
  return MODEL_CANDIDATES.every(({ model }) => (state.blockedUntil[model] || 0) > now);
}

const GEMINI_TIMEOUT_MS = 3000;

export async function generateCuratedJson(params: {
  agentName: string;
  systemInstruction: string;
  contents: string;
  responseSchema: Schema;
}): Promise<
  | { ok: true; text: string; model: string }
  | { ok: false; rateLimited: boolean; error: string }
> {
  const client = getAiClient();
  if (!client) {
    return {
      ok: false,
      rateLimited: false,
      error: "GEMINI_API_KEY is not configured on the server.",
    };
  }

  const state = loadQuotaState();
  const now = Date.now();
  const deadline = now + GEMINI_TIMEOUT_MS;
  let lastError = "Gemini quota temporarily exhausted.";
  let sawRateLimit = false;

  for (const candidate of MODEL_CANDIDATES) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 150) {
      lastError = `Gemini request timed out after ${GEMINI_TIMEOUT_MS}ms`;
      break;
    }

    const blockedUntil = state.blockedUntil[candidate.model] || 0;
    if (blockedUntil > now) {
      sawRateLimit = true;
      continue;
    }

    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    try {
      const response = await Promise.race([
        client.models.generateContent({
          model: candidate.model,
          contents: params.contents,
          config: {
            systemInstruction: params.systemInstruction,
            thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
            responseMimeType: "application/json",
            responseSchema: params.responseSchema,
          },
        }),
        new Promise<never>((_, reject) => {
          timeoutHandle = setTimeout(() => {
            reject(new Error(`Gemini request timed out after ${GEMINI_TIMEOUT_MS}ms`));
          }, remainingMs);
        }),
      ]);

      const text = (response.text ?? "[]").trim();
      return { ok: true, text, model: candidate.model };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      lastError = msg;

      if (msg.includes("timed out")) {
        console.warn(`[${params.agentName}] ${candidate.model} timed out after ${GEMINI_TIMEOUT_MS}ms (using fallback).`);
        return { ok: false, rateLimited: false, error: msg };
      }

      if (isRateLimitError(msg)) {
        sawRateLimit = true;
        const delayMs = parseRetryDelayMs(msg);
        const until = Date.now() + delayMs;
        state.blockedUntil[candidate.model] = until;
        saveQuotaState();

        const warnKey = `${candidate.model}:${Math.floor(until / 60_000)}`;
        if (!warnedCooldownKeys.has(warnKey)) {
          warnedCooldownKeys.add(warnKey);
          const mins = Math.max(1, Math.round(delayMs / 60_000));
          console.warn(
            `[${params.agentName}] ${candidate.model} quota reached; cooling down for ~${mins}m (fallback active).`
          );
        }
        continue;
      }

      console.error(`[${params.agentName}] Gemini error (${candidate.model}):`, msg);
      return { ok: false, rateLimited: false, error: msg };
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  }

  return {
    ok: false,
    rateLimited: sawRateLimit,
    error: sawRateLimit
      ? "Gemini free-tier quota temporarily reached; using live local curation until quota resets."
      : lastError,
  };
}
