import type { ShopHit, ShopRegion, ShopSearchOutcome } from "./types.ts";
import {
  braveQuotaTelemetryFields,
  braveResetSeconds,
  classifyBraveQuotaError,
  parseBraveRateLimitHeaders,
  recordProviderQuota,
  type QuotaTrigger,
} from "../../ai/provider-quota-telemetry.ts";

export const BRAVE_SEARCH_URL = "https://api.search.brave.com/res/v1/web/search";
const SEARCH_TIMEOUT_MS = 12_000;
export const BRAVE_RESULT_COUNT = 20;

const BRAVE_LOCALE: Record<string, { search: string; ui: string }> = {
  DE: { search: "de", ui: "de-DE" },
  AT: { search: "de", ui: "de-AT" },
  CH: { search: "de", ui: "de-CH" },
  NL: { search: "nl", ui: "nl-NL" },
  BE: { search: "nl", ui: "nl-BE" },
  FR: { search: "fr", ui: "fr-FR" },
  IT: { search: "it", ui: "it-IT" },
  ES: { search: "es", ui: "es-ES" },
  PL: { search: "pl", ui: "pl-PL" },
  SE: { search: "sv", ui: "sv-SE" },
  GB: { search: "en", ui: "en-GB" },
  US: { search: "en", ui: "en-US" },
  IN: { search: "en", ui: "en-IN" },
};

export type BraveSearchOptions = {
  trigger?: QuotaTrigger;
  timeoutMs?: number;
};

export function braveLocale(regionId: string): { searchLang: string; uiLang: string } {
  const row = BRAVE_LOCALE[regionId.trim().toUpperCase()] ?? { search: "en", ui: "en-US" };
  return { searchLang: row.search, uiLang: row.ui };
}

/** One `site:` clause, or a parenthesized OR of several. The country name is never appended. */
export function buildBraveQuery(query: string, domains: string[]): string {
  const q = query.trim();
  const hosts = domains.map((host) => host.trim()).filter(Boolean);
  if (hosts.length === 0) return q;
  if (hosts.length === 1) return `site:${hosts[0]} ${q}`.trim();
  return `(${hosts.map((host) => `site:${host}`).join(" OR ")}) ${q}`.trim();
}

export function braveSearchUrl(query: string, region: ShopRegion, domains: string[]): string {
  const locale = braveLocale(region.id);
  const params = new URLSearchParams({
    q: buildBraveQuery(query, domains),
    count: String(BRAVE_RESULT_COUNT),
    country: region.id.toLowerCase(),
    search_lang: locale.searchLang,
    ui_lang: locale.uiLang,
    result_filter: "web",
    extra_snippets: "1",
  });
  return `${BRAVE_SEARCH_URL}?${params.toString()}`;
}

function isTimeout(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String((error as { name?: unknown }).name ?? "") : "";
  return name === "TimeoutError" || name === "AbortError";
}

function recordBraveQuota(input: {
  status?: number;
  timedOut?: boolean;
  trigger?: QuotaTrigger;
  headers?: { get(name: string): string | null };
}): void {
  const snapshot = input.headers ? parseBraveRateLimitHeaders(input.headers) : {};
  const errorCode = input.timedOut
    ? "other"
    : classifyBraveQuotaError({
        status: input.status,
        remainingMonthly: snapshot.remainingMonthly,
      });
  const fields = braveQuotaTelemetryFields(snapshot);
  recordProviderQuota({
    provider: "brave",
    model: "search",
    operation: "search",
    status: input.status,
    timedOut: input.timedOut,
    errorCode,
    trigger: input.trigger,
    remaining: fields.remaining,
    limit: fields.limit,
    retryAfterS: fields.retryAfterS,
    resetS: braveResetSeconds(snapshot, errorCode),
  });
}

/** Brave web search with HTTP status & error metadata. The host lives only in this file. */
export async function searchWithMeta(
  query: string,
  region: ShopRegion,
  domains: string[],
  apiKey = "",
  options?: BraveSearchOptions,
): Promise<ShopSearchOutcome> {
  const key = apiKey.trim();
  if (!key || domains.length === 0) return { hits: [] };
  const endpoint = braveSearchUrl(query, region, domains);
  let status: number | undefined;
  let recorded = false;
  try {
    const response = await fetch(endpoint, {
      signal: AbortSignal.timeout(options?.timeoutMs ?? SEARCH_TIMEOUT_MS),
      headers: { Accept: "application/json", "X-Subscription-Token": key },
    });
    status = response.status;
    recordBraveQuota({
      status,
      trigger: options?.trigger,
      headers: response.headers,
    });
    recorded = true;
    if (!response.ok) return { hits: [], status };
    const body = (await response.json()) as {
      web?: { results?: { url?: string; title?: string; description?: string; thumbnail?: { src?: string } }[] };
    };
    const hits: ShopHit[] = [];
    for (const row of body.web?.results ?? []) {
      if (!row.url) continue;
      hits.push({
        url: row.url,
        title: row.title,
        snippet: row.description,
        imageUrl: row.thumbnail?.src,
      });
    }
    return { hits, status };
  } catch (error) {
    const timedOut = isTimeout(error);
    if (!recorded) recordBraveQuota({ status, timedOut, trigger: options?.trigger });
    return { hits: [], status, timedOut, error };
  }
}

/** Brave web search. The host lives only in this file. */
export async function search(
  query: string,
  region: ShopRegion,
  domains: string[],
  apiKey = "",
): Promise<ShopHit[]> {
  const outcome = await searchWithMeta(query, region, domains, apiKey);
  return outcome.hits;
}
