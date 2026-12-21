import { COPY } from "../../errors/copy.ts";
import type { ProductSearchOutcome, ProductSearchRequest, VisionResult } from "./types.ts";

export const XAI_CHAT_URL = "https://api.x.ai/v1/chat/completions";
export const XAI_RESPONSES_URL = "https://api.x.ai/v1/responses";

const VISION_MODEL = "grok-4.5";

/** The only place that reads XAI_API_KEY. */
export function readXaiApiKey(env: { XAI_API_KEY?: string } = process.env): string {
  return env.XAI_API_KEY?.trim() ?? "";
}

/** Chat completion used to describe a look photo. No other file may call this host. */
export async function describeImage(
  apiKey: string,
  body: Record<string, unknown>,
): Promise<VisionResult> {
  try {
    const response = await fetch(XAI_CHAT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model: VISION_MODEL, ...body }),
    });
    if (!response.ok) {
      return { ok: false, error: COPY.findUnavailable };
    }
    const json = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
      citations?: string[];
    };
    const text = json.choices?.[0]?.message?.content ?? "";
    const citations = Array.isArray(json.citations)
      ? json.citations.filter((item) => typeof item === "string")
      : [];
    return { ok: true, text, citations };
  } catch {
    return { ok: false, error: COPY.findUnavailable };
  }
}

function isTimeout(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String((error as { name?: unknown }).name ?? "") : "";
  return name === "TimeoutError" || name === "AbortError";
}

/** Live product search with HTTP status & error metadata. */
export async function searchProductsWithMeta(
  input: ProductSearchRequest,
): Promise<ProductSearchOutcome> {
  try {
    const response = await fetch(XAI_RESPONSES_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${input.apiKey}`,
      },
      body: JSON.stringify({
        model: input.model,
        stream: true,
        max_tool_calls: 1,
        include: ["web_search_call.action.sources"],
        input: input.prompt,
        tools: [
          {
            type: "web_search",
            filters: { allowed_domains: input.domains },
          },
        ],
      }),
      signal: input.signal,
    });
    if (!response.ok) return { response: null, status: response.status };
    return { response, status: response.status };
  } catch (error) {
    return { response: null, timedOut: isTimeout(error), error };
  }
}

/** Live product search. Returns null when the vendor refuses the request. */
export async function searchProducts(input: ProductSearchRequest): Promise<Response | null> {
  const outcome = await searchProductsWithMeta(input);
  return outcome.response;
}
