import {
  describeImage as geminiDescribe,
  readGeminiApiKey,
  searchProducts as geminiSearch,
  searchProductsWithMeta as geminiSearchWithMeta,
} from "./gemini.ts";
import {
  describeImage as stubDescribe,
  searchProducts as stubSearch,
  searchProductsWithMeta as stubSearchWithMeta,
} from "./stub.ts";
import type {
  AiProviderName,
  ProductSearchOutcome,
  ProductSearchRequest,
  VisionResult,
} from "./types.ts";
import {
  describeImage as xaiDescribe,
  readXaiApiKey,
  searchProducts as xaiSearch,
  searchProductsWithMeta as xaiSearchWithMeta,
} from "./xai.ts";
import { unknownProvider } from "../unknown.ts";

export type {
  AiProvider,
  AiProviderName,
  ProductSearchOutcome,
  ProductSearchRequest,
  VisionResult,
} from "./types.ts";
export { readXaiApiKey } from "./xai.ts";
export { readGeminiApiKey } from "./gemini.ts";

type Env = {
  AI_PROVIDER?: string;
  XAI_API_KEY?: string;
  GEMINI_API_KEY?: string;
  GOOGLE_API_KEY?: string;
};

const AI_PROVIDERS = ["xai", "gemini", "stub"] as const;

/** Read once per call from the env snapshot. `xai` only when a key is present, unless forced. */
export function resolveAiProvider(env: Env = process.env): AiProviderName {
  const named = env.AI_PROVIDER?.trim().toLowerCase();
  if (named && named !== "xai" && named !== "gemini" && named !== "stub") {
    unknownProvider("AI_PROVIDER", named, AI_PROVIDERS);
  }
  if (named === "stub") return "stub";
  if (named === "gemini") return "gemini";
  if (named === "xai") return "xai";
  return readXaiApiKey(env) ? "xai" : "stub";
}

/** Key for the selected provider. Unset AI_PROVIDER still prefers xAI. */
export function readAiApiKey(env: Env = process.env): string {
  const provider = resolveAiProvider(env);
  if (provider === "gemini") return readGeminiApiKey(env);
  if (provider === "xai") return readXaiApiKey(env);
  return "";
}

/** Same gate the product used before the adapter split: no key means not available. */
export function aiAvailable(env: Env = process.env): boolean {
  const provider = resolveAiProvider(env);
  if (provider === "xai") return Boolean(readXaiApiKey(env));
  if (provider === "gemini") return Boolean(readGeminiApiKey(env));
  return false;
}

function xaiSelected(apiKey: string): boolean {
  return resolveAiProvider() === "xai" && Boolean(apiKey);
}

function geminiSelected(): boolean {
  return resolveAiProvider() === "gemini";
}

export async function describeImage(
  apiKey: string,
  body: Record<string, unknown>,
): Promise<VisionResult> {
  if (geminiSelected()) {
    const key = apiKey.trim() || readGeminiApiKey();
    if (!key) return stubDescribe();
    return geminiDescribe(key, body);
  }
  if (!xaiSelected(apiKey)) return stubDescribe();
  return xaiDescribe(apiKey, body);
}

export async function searchProducts(input: ProductSearchRequest): Promise<Response | null> {
  if (geminiSelected()) {
    const key = input.apiKey.trim() || readGeminiApiKey();
    if (!key) return stubSearch();
    return geminiSearch({ ...input, apiKey: key });
  }
  if (!xaiSelected(input.apiKey)) return stubSearch();
  return xaiSearch(input);
}

export async function searchProductsWithMeta(
  input: ProductSearchRequest,
): Promise<ProductSearchOutcome> {
  if (geminiSelected()) {
    const key = input.apiKey.trim() || readGeminiApiKey();
    if (!key) return stubSearchWithMeta();
    return geminiSearchWithMeta({ ...input, apiKey: key });
  }
  if (!xaiSelected(input.apiKey)) return stubSearchWithMeta();
  return xaiSearchWithMeta(input);
}
