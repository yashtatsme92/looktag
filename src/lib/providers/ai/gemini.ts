import { COPY } from "../../errors/copy.ts";
import {
  classifyGeminiQuotaError,
  parseRetryAfterSeconds,
  recordProviderQuota,
  type QuotaTrigger,
} from "../../ai/provider-quota-telemetry.ts";
import type { ProductSearchOutcome, ProductSearchRequest, VisionResult } from "./types.ts";

export const GEMINI_API_HOST = "generativelanguage.googleapis.com";
export const GEMINI_FLASH_LITE_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_GENERATE_URL = `https://${GEMINI_API_HOST}/v1beta/models/${GEMINI_FLASH_LITE_MODEL}:generateContent`;

const VISION_TIMEOUT_MS = 20_000;

type GeminiEnv = {
  GEMINI_API_KEY?: string;
  GOOGLE_API_KEY?: string;
};

type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

type GeminiUsage = {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
};

type GeminiResponsePart = { text?: string; thought?: boolean };

type GeminiResponseBody = {
  candidates?: { content?: { parts?: GeminiResponsePart[] } }[];
  usageMetadata?: GeminiUsage;
  error?: {
    status?: string;
    message?: string;
    details?: unknown[];
  };
};

const TRANSIENT_BACKOFF_MS = 500;

/** Strict pieces schema for describe_image. Coordinates are percents, 8..92. */
export const PIECES_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    pieces: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          brand: { type: "STRING" },
          query: { type: "STRING" },
          queryLocal: { type: "STRING" },
          x: { type: "INTEGER", minimum: 8, maximum: 92 },
          y: { type: "INTEGER", minimum: 8, maximum: 92 },
        },
        required: ["name", "brand", "query", "x", "y"],
      },
    },
  },
  required: ["pieces"],
};

/** Reads GEMINI_API_KEY, then GOOGLE_API_KEY. Never logs the value. */
export function readGeminiApiKey(env: GeminiEnv = process.env): string {
  return (env.GEMINI_API_KEY || env.GOOGLE_API_KEY || "").trim();
}

function isTimeout(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String((error as { name?: unknown }).name ?? "") : "";
  return name === "TimeoutError" || name === "AbortError";
}

function parseDataUrl(url: string): { mimeType: string; data: string } | null {
  const match = url.match(/^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  return { mimeType: match[1]!.trim() || "image/jpeg", data: match[2]!.replace(/\s+/g, "") };
}

function partsFromContent(content: unknown): GeminiPart[] {
  if (typeof content === "string" && content.trim()) return [{ text: content }];
  if (!Array.isArray(content)) return [];
  const parts: GeminiPart[] = [];
  for (const item of content) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (row.type === "text" && typeof row.text === "string" && row.text.trim()) {
      parts.push({ text: row.text });
      continue;
    }
    if (row.type === "image_url") {
      const image = row.image_url;
      const url =
        typeof image === "string"
          ? image
          : image && typeof image === "object" && typeof (image as { url?: unknown }).url === "string"
            ? (image as { url: string }).url
            : "";
      const parsed = parseDataUrl(url);
      if (parsed) parts.push({ inlineData: parsed });
    }
  }
  return parts;
}

/** Translate the xAI-style vision body used by Looktag into Gemini generateContent. */
export function toGeminiGenerateBody(body: Record<string, unknown>): Record<string, unknown> {
  const contents: { role: string; parts: GeminiPart[] }[] = [];
  const messages = Array.isArray(body.messages) ? body.messages : [];
  for (const message of messages) {
    if (!message || typeof message !== "object") continue;
    const row = message as Record<string, unknown>;
    const parts = partsFromContent(row.content);
    if (parts.length === 0) continue;
    contents.push({ role: "user", parts });
  }
  if (contents.length === 0 && typeof body.prompt === "string" && body.prompt.trim()) {
    contents.push({ role: "user", parts: [{ text: body.prompt }] });
  }

  const generationConfig: Record<string, unknown> = {};
  if (typeof body.max_tokens === "number" && Number.isFinite(body.max_tokens)) {
    generationConfig.maxOutputTokens = Math.max(1, Math.round(body.max_tokens));
  }
  const format = body.response_format;
  if (format && typeof format === "object" && (format as { type?: unknown }).type === "json_object") {
    generationConfig.responseMimeType = "application/json";
  }

  const hasImage = contents.some((entry) => entry.parts.some((part) => "inlineData" in part));
  if (hasImage) {
    generationConfig.thinkingConfig = { thinkingLevel: "MINIMAL" };
    if (generationConfig.responseMimeType === "application/json" && body.singlePiece !== true) {
      generationConfig.responseSchema = PIECES_RESPONSE_SCHEMA;
    }
  }

  const payload: Record<string, unknown> = { contents };
  if (Object.keys(generationConfig).length > 0) payload.generationConfig = generationConfig;
  return payload;
}

function candidateText(json: GeminiResponseBody): string {
  const parts = json.candidates?.[0]?.content?.parts ?? [];
  return parts
    .filter((part) => part.thought !== true)
    .map((part) => (typeof part.text === "string" ? part.text : ""))
    .filter(Boolean)
    .join("");
}

function isTransientStatus(status: number): boolean {
  return status >= 500 && status <= 599;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function readQuotaMetric(json: GeminiResponseBody | null): string | undefined {
  const details = json?.error?.details;
  if (!Array.isArray(details)) return undefined;
  for (const detail of details) {
    if (!detail || typeof detail !== "object") continue;
    const row = detail as Record<string, unknown>;
    const metadata = row.metadata;
    if (metadata && typeof metadata === "object") {
      const meta = metadata as Record<string, unknown>;
      if (typeof meta.quota_metric === "string" && meta.quota_metric.trim()) return meta.quota_metric;
      if (typeof meta.quota_limit === "string" && meta.quota_limit.trim()) return meta.quota_limit;
    }
    const violations = row.violations;
    if (Array.isArray(violations)) {
      for (const violation of violations) {
        if (!violation || typeof violation !== "object") continue;
        const item = violation as Record<string, unknown>;
        if (typeof item.quotaMetric === "string" && item.quotaMetric.trim()) return item.quotaMetric;
        if (typeof item.subject === "string" && item.subject.trim()) return item.subject;
      }
    }
  }
  if (typeof json?.error?.status === "string" && json.error.status.trim()) return json.error.status;
  return undefined;
}

function retryDelaySeconds(json: GeminiResponseBody | null): number | undefined {
  const details = json?.error?.details;
  if (!Array.isArray(details)) return undefined;
  for (const detail of details) {
    if (!detail || typeof detail !== "object") continue;
    const delay = (detail as { retryDelay?: unknown }).retryDelay;
    if (typeof delay === "string") {
      const match = delay.trim().match(/^(\d+(?:\.\d+)?)s$/);
      if (match) return Math.max(0, Math.round(Number(match[1])));
    }
  }
  return undefined;
}

async function readJsonSafe(response: Response): Promise<GeminiResponseBody | null> {
  try {
    return (await response.json()) as GeminiResponseBody;
  } catch {
    return null;
  }
}

function recordGeminiCall(input: {
  operation: "describe_image" | "search_products";
  status?: number;
  timedOut?: boolean;
  trigger?: QuotaTrigger;
  headers?: { get(name: string): string | null };
  body?: GeminiResponseBody | null;
}): void {
  const usage = input.body?.usageMetadata;
  recordProviderQuota({
    provider: "gemini",
    model: GEMINI_FLASH_LITE_MODEL,
    operation: input.operation,
    status: input.status,
    timedOut: input.timedOut,
    errorCode: input.timedOut ? "other" : classifyGeminiQuotaError(input.status),
    trigger: input.trigger,
    quotaMetric: readQuotaMetric(input.body ?? null),
    retryAfterS:
      parseRetryAfterSeconds(input.headers?.get("retry-after") ?? null) ??
      retryDelaySeconds(input.body ?? null),
    inputTokens: usage?.promptTokenCount,
    outputTokens: usage?.candidatesTokenCount,
  });
}

async function generateContent(input: {
  apiKey: string;
  body: Record<string, unknown>;
  signal?: AbortSignal;
  operation: "describe_image" | "search_products";
  trigger?: QuotaTrigger;
}): Promise<{ response: Response; json: GeminiResponseBody | null; status: number }> {
  const response = await fetch(GEMINI_GENERATE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": input.apiKey,
    },
    body: JSON.stringify(input.body),
    signal: input.signal ?? AbortSignal.timeout(VISION_TIMEOUT_MS),
  });
  const json = await readJsonSafe(response);
  recordGeminiCall({
    operation: input.operation,
    status: response.status,
    trigger: input.trigger,
    headers: response.headers,
    body: json,
  });
  return { response, json, status: response.status };
}

function sseFromText(text: string): Response {
  const payload = `data: ${JSON.stringify({ text })}\n\ndata: [DONE]\n\n`;
  return new Response(payload, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

/** Chat completion used to describe a look photo. No other file may call this host. */
export async function describeImage(
  apiKey: string,
  body: Record<string, unknown>,
): Promise<VisionResult> {
  const key = apiKey.trim() || readGeminiApiKey();
  if (!key) return { ok: false, error: COPY.findUnavailable };
  const payload = toGeminiGenerateBody(body);
  try {
    let outcome = await generateContent({
      apiKey: key,
      body: payload,
      operation: "describe_image",
    });
    if (isTransientStatus(outcome.status)) {
      await sleep(TRANSIENT_BACKOFF_MS);
      try {
        outcome = await generateContent({
          apiKey: key,
          body: payload,
          operation: "describe_image",
        });
      } catch (error) {
        recordGeminiCall({
          operation: "describe_image",
          timedOut: isTimeout(error),
        });
        return { ok: false, error: COPY.findRetry };
      }
    }
    if (!outcome.response.ok || !outcome.json) {
      return {
        ok: false,
        error: isTransientStatus(outcome.status) ? COPY.findRetry : COPY.findUnavailable,
      };
    }
    const text = candidateText(outcome.json);
    return { ok: true, text, citations: [] };
  } catch (error) {
    recordGeminiCall({
      operation: "describe_image",
      timedOut: isTimeout(error),
    });
    return { ok: false, error: COPY.findUnavailable };
  }
}

/** Live product search with HTTP status & error metadata. */
export async function searchProductsWithMeta(
  input: ProductSearchRequest,
): Promise<ProductSearchOutcome> {
  const key = input.apiKey.trim() || readGeminiApiKey();
  if (!key) return { response: null };
  try {
    const outcome = await generateContent({
      apiKey: key,
      body: toGeminiGenerateBody({
        prompt: input.prompt,
        response_format: { type: "json_object" },
      }),
      signal: input.signal,
      operation: "search_products",
    });
    if (!outcome.response.ok || !outcome.json) {
      return { response: null, status: outcome.status };
    }
    return { response: sseFromText(candidateText(outcome.json)), status: outcome.status };
  } catch (error) {
    const timedOut = isTimeout(error);
    recordGeminiCall({ operation: "search_products", timedOut });
    return { response: null, timedOut, error };
  }
}

/** Live product search. Returns null when the vendor refuses the request. */
export async function searchProducts(input: ProductSearchRequest): Promise<Response | null> {
  const outcome = await searchProductsWithMeta(input);
  return outcome.response;
}
