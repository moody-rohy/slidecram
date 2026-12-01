import "server-only";
import { GoogleGenAI, ApiError } from "@google/genai";

/**
 * Thin wrapper around the official @google/genai SDK.
 *
 * Model choice (checked against Google's deprecation page, Dec 2026):
 * - text-embedding-004 was shut down on 14 Jan 2026 → gemini-embedding-001,
 *   truncated to 768 dims with outputDimensionality (and re-normalised).
 * - gemini-2.5-flash is no longer offered to new API users (404); Google
 *   recommends Gemini 3.8 Flash / 3.5 Flash-Lite for new projects. In live
 *   testing on the free tier 3.8 Flash was often overloaded (503) and slow, so
 *   3.5 Flash-Lite goes first. Models in GEMINI_MODELS are tried in order and
 *   any failure other than a bad key falls through to the next one.
 */

export const EMBEDDING_DIMS = 768;
const DEFAULT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-2.5-flash"];
/** Hard cap per model call, so one overloaded model can't stall a whole deck. */
const CALL_TIMEOUT_MS = 60_000;

export function generationModels(): string[] {
  const fromEnv = (process.env.GEMINI_MODELS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return fromEnv.length ? fromEnv : DEFAULT_MODELS;
}

export const embeddingModel = () => process.env.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-001";

let client: GoogleGenAI | null = null;
function ai(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.replace(/\s+/g, "");
  if (!apiKey) throw new AiError("config", "GEMINI_API_KEY is not set on the server.");
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

export class AiError extends Error {
  constructor(
    public code: "quota" | "config" | "invalid-output" | "upstream",
    message: string,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function statusOf(err: unknown): number | undefined {
  if (err instanceof ApiError) return err.status;
  const s = (err as { status?: unknown })?.status;
  return typeof s === "number" ? s : undefined;
}

/** Google returns e.g. "Please retry in 12.3s" for per-minute limits. */
function retryDelayMs(err: unknown): number | null {
  const m = String((err as Error)?.message ?? "").match(/retry in ([\d.]+)s/i);
  return m ? Math.ceil(parseFloat(m[1]) * 1000) : null;
}

function isDailyQuota(err: unknown): boolean {
  return /per\s*day|PerDay|daily/i.test(String((err as Error)?.message ?? ""));
}

/**
 * Retry 429/5xx with backoff. Per-minute limits are waited out (up to ~40 s);
 * daily limits and unknown models throw immediately so the caller can try the
 * next model.
 */
async function withRetry<T>(fn: () => Promise<T>, attempts = 4): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = statusOf(err);
      const retryable = status === 429 || status === 500 || status === 503 || status === 504;
      if (!retryable || (status === 429 && isDailyQuota(err)) || i === attempts - 1) throw err;
      const wait = retryDelayMs(err) ?? Math.min(20_000, 1500 * 2 ** i) + Math.random() * 500;
      if (wait > 40_000) throw err;
      await sleep(wait);
    }
  }
  throw lastErr;
}

function toAiError(err: unknown): AiError {
  if (err instanceof AiError) return err;
  const status = statusOf(err);
  if (status === 429)
    return new AiError("quota", "The free AI quota is used up for now. Please try again in a few minutes (or tomorrow if the daily limit was hit).");
  if (status === 401 || status === 403) return new AiError("config", "The server's Gemini API key was rejected.");
  return new AiError("upstream", "The AI service had a problem. Please try again.");
}

/** Generate structured JSON with the first model that works. */
export type ImagePart = { mimeType: string; data: string };

export async function generateJson(opts: {
  system: string;
  user: string;
  images?: ImagePart[];
  schema: unknown;
  temperature?: number;
}): Promise<{ data: unknown; model: string }> {
  let lastErr: unknown;
  for (const model of generationModels()) {
    try {
      // Only one retry per model: falling back to another model is faster than waiting.
      const res = await withRetry(() =>
        ai().models.generateContent({
          model,
          contents: opts.images?.length
            ? [{ role: "user", parts: [{ text: opts.user }, ...opts.images.map((img) => ({ inlineData: img }))] }]
            : opts.user,
          config: {
            systemInstruction: opts.system,
            responseMimeType: "application/json",
            responseJsonSchema: opts.schema,
            temperature: opts.temperature ?? 0.3,
            httpOptions: { timeout: CALL_TIMEOUT_MS },
          },
        }),
        2,
      );
      const raw = res.text ?? "";
      try {
        return { data: JSON.parse(raw), model };
      } catch {
        throw new AiError("invalid-output", "The AI returned malformed JSON.");
      }
    } catch (err) {
      lastErr = err;
      const status = statusOf(err);
      console.warn(`gemini ${model} failed`, status ?? "", String((err as Error)?.message ?? "").slice(0, 300));
      // A bad key won't work on any model; everything else (404 retired model,
      // 429 quota, 5xx overloaded, malformed output) falls through to the next one.
      if (status === 401 || status === 403) throw toAiError(err);
      continue;
    }
  }
  throw toAiError(lastErr);
}

function normalize(v: number[]): number[] {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / n);
}

/** Embed many texts (batched 100 per request), returning unit vectors. */
export async function embed(texts: string[], taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" | "SEMANTIC_SIMILARITY"): Promise<number[][]> {
  const out: number[][] = [];
  try {
    for (let i = 0; i < texts.length; i += 100) {
      const batch = texts.slice(i, i + 100);
      const res = await withRetry(() =>
        ai().models.embedContent({
          model: embeddingModel(),
          contents: batch,
          config: { taskType, outputDimensionality: EMBEDDING_DIMS },
        }),
      );
      const vecs = res.embeddings?.map((e) => e.values ?? []) ?? [];
      if (vecs.length !== batch.length || vecs.some((v) => v.length !== EMBEDDING_DIMS))
        throw new AiError("invalid-output", "Embedding response had an unexpected shape.");
      out.push(...vecs.map(normalize));
    }
  } catch (err) {
    throw toAiError(err);
  }
  return out;
}

/** Diagnostics: try a tiny structured call on each configured model; returns status per model. */
export async function probeModels(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const model of generationModels()) {
    try {
      const res = await ai().models.generateContent({
        model,
        contents: "Return {\"ok\": true}",
        config: { responseMimeType: "application/json", responseJsonSchema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] } },
      });
      out[model] = res.text ? "ok" : "empty";
    } catch (err) {
      const msg = String((err as Error)?.message ?? "");
      const reason = msg.match(/"status":\s*"([A-Z_]+)"/)?.[1] ?? "";
      out[model] = `error ${statusOf(err) ?? ""} ${reason}`.trim();
    }
  }
  return out;
}
