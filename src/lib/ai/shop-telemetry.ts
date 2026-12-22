/**
 * Server-side observability for shop search & product-page resolution.
 * Emits OTLP metrics + structured logs (via Looktag's observability runtime)
 * and a fire-and-forget server-side PostHog event (`shop_search_checked`).
 *
 * Strictly no PII: never log or send user IDs, emails, IPs, API keys,
 * or full product URLs on shop probes (only normalized `retailer_domain`).
 * `recordSearchStage` may log a truncated query and up to three dropped URLs
 * when a search returns nothing. It still never logs secrets.
 */

import { emitLog, recordMetric } from "../observability/runtime.ts";

export const SHOP_SEARCH_CHECKED_EVENT = "shop_search_checked";
export const POSTHOG_EU_CAPTURE_URL = "https://eu.i.posthog.com/capture/";
const POSTHOG_TIMEOUT_MS = 2_000;

export type ShopStatusCode = "200" | "403" | "429" | "5xx" | "timeout" | "other";
export type ShopTrigger = "user" | "canary";
export type ShopOperation = "search" | "link_parse";
export type ShopErrorType =
  | "none"
  | "blocked"
  | "rate_limited"
  | "server_error"
  | "timeout"
  | "network_error"
  | "http_error"
  | "no_results"
  | "parse_error";

const VALID_PROVIDERS = new Set(["xai", "brave", "google", "duckduckgo", "direct"]);
const HOSTNAME_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/**
 * Dedicated server-side hostname validator.
 * Accepts normalized lowercase hostnames (including IN and non-catalog shops);
 * intentionally does NOT gate with `isValidRetailerDomain()`.
 */
export function isValidShopHostname(hostname: string): boolean {
  if (!hostname || hostname.length > 253) return false;
  if (IPV4_RE.test(hostname)) return false;
  return HOSTNAME_RE.test(hostname);
}

/**
 * Normalize a raw URL or hostname into a lowercase `retailer_domain` with
 * leading `www.` stripped. Returns `null` if invalid.
 */
export function normalizeRetailerDomain(input: string | null | undefined): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  let host = trimmed;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
      host = parsed.hostname;
    } catch {
      return null;
    }
  } else {
    // Reject paths, queries, fragments, ports, credentials, or whitespace in bare hostnames.
    if (/[\s/?#@:]/.test(trimmed)) return null;
  }

  host = host.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
  return isValidShopHostname(host) ? host : null;
}

export function isTimeoutError(error: unknown): boolean {
  if (!error) return false;
  if (error instanceof Error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") return true;
    if (/timeout|timed out|aborted/i.test(error.message)) return true;
  }
  if (typeof error === "object" && error !== null && "name" in error) {
    const name = String((error as { name?: unknown }).name ?? "");
    if (name === "TimeoutError" || name === "AbortError") return true;
  }
  return false;
}

export function bucketStatusCode(input: {
  status?: number;
  timedOut?: boolean;
  error?: unknown;
}): ShopStatusCode {
  if (input.timedOut || isTimeoutError(input.error)) return "timeout";
  const status = input.status;
  if (typeof status === "number" && Number.isFinite(status)) {
    if (status >= 200 && status < 300) return "200";
    if (status === 403) return "403";
    if (status === 429) return "429";
    if (status >= 500 && status <= 599) return "5xx";
    return "other";
  }
  return "other";
}

export function classifyShopError(input: {
  status?: number;
  statusCode: ShopStatusCode;
  timedOut?: boolean;
  error?: unknown;
  resolvedProductPage: boolean;
}): ShopErrorType {
  if (input.statusCode === "timeout") return "timeout";
  if (input.statusCode === "403") return "blocked";
  if (input.statusCode === "429") return "rate_limited";
  if (input.statusCode === "5xx") return "server_error";
  if (input.error) return "network_error";
  if (typeof input.status === "number" && (input.status < 200 || input.status >= 300)) {
    return "http_error";
  }
  if (!input.resolvedProductPage) return "no_results";
  return "none";
}

function normalizeProvider(provider: string | undefined): string {
  const clean = (provider ?? "").trim().toLowerCase();
  if (clean === "google-cse") return "google";
  return VALID_PROVIDERS.has(clean) ? clean : "other";
}

function normalizeRegion(region: string | undefined): string {
  const clean = (region ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(clean) ? clean : "unknown";
}

export type ShopProbeLabels = {
  retailer_domain: string;
  provider: string;
  region: string;
  status_code: ShopStatusCode;
  resolved_product_page: boolean;
  trigger: ShopTrigger;
  operation: ShopOperation;
  error_type: ShopErrorType;
};

export type ShopProbeInput = {
  retailerDomain: string;
  provider: string;
  region: string;
  status?: number;
  statusCode?: ShopStatusCode;
  resolvedProductPage: boolean;
  trigger?: ShopTrigger;
  operation: ShopOperation;
  errorType?: ShopErrorType;
  error?: unknown;
  timedOut?: boolean;
  resultCount: number;
  durationMs: number;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
};

const pendingCaptures = new Set<Promise<void>>();

/** Wait for any in-flight fire-and-forget PostHog captures to finish (used by canary CLI & tests). */
export async function flushShopTelemetry(): Promise<void> {
  if (pendingCaptures.size === 0) return;
  await Promise.allSettled([...pendingCaptures]);
}

function readPosthogApiKey(env?: Record<string, string | undefined>): string {
  const source = env ?? (typeof process === "undefined" ? {} : process.env);
  return (source.POSTHOG_API_KEY || source.VITE_POSTHOG_KEY || "").trim();
}

function captureShopPosthog(
  labels: ShopProbeLabels,
  resultCount: number,
  durationMs: number,
  env?: Record<string, string | undefined>,
  fetchImpl?: typeof fetch,
): void {
  const apiKey = readPosthogApiKey(env);
  if (!apiKey) return;

  const doFetch = fetchImpl ?? (typeof fetch === "function" ? fetch : undefined);
  if (!doFetch) return;

  const distinctId = labels.trigger === "canary" ? "system:canary" : "system:shop-telemetry";
  const payload = {
    api_key: apiKey,
    event: SHOP_SEARCH_CHECKED_EVENT,
    distinct_id: distinctId,
    properties: {
      ...labels,
      result_count: resultCount,
      duration_ms: durationMs,
    },
  };

  let promise: Promise<void>;
  try {
    promise = Promise.resolve(
      doFetch(POSTHOG_EU_CAPTURE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(POSTHOG_TIMEOUT_MS),
      }),
    )
      .then(() => undefined)
      .catch(() => undefined);
  } catch {
    return;
  }

  pendingCaptures.add(promise);
  void promise.finally(() => {
    pendingCaptures.delete(promise);
  });
}

/**
 * Record one shop search or product-page probe across OTLP metrics,
 * OTLP structured logs, and fire-and-forget server-side PostHog capture.
 * Never throws.
 */
export function recordShopProbe(input: ShopProbeInput): ShopProbeLabels {
  const statusCode =
    input.statusCode ??
    bucketStatusCode({
      status: input.status,
      timedOut: input.timedOut,
      error: input.error,
    });
  const resolved = Boolean(input.resolvedProductPage);
  const errorType =
    input.errorType ??
    classifyShopError({
      status: input.status,
      statusCode,
      timedOut: input.timedOut,
      error: input.error,
      resolvedProductPage: resolved,
    });
  const trigger: ShopTrigger = input.trigger === "canary" ? "canary" : "user";
  const operation: ShopOperation = input.operation === "link_parse" ? "link_parse" : "search";
  const retailerDomain = normalizeRetailerDomain(input.retailerDomain) ?? "unknown";
  const safeResultCount = Number.isFinite(input.resultCount) ? Math.max(0, Math.round(input.resultCount)) : 0;
  const safeDurationMs = Number.isFinite(input.durationMs) ? Math.max(0, Math.round(input.durationMs)) : 0;

  const labels: ShopProbeLabels = {
    retailer_domain: retailerDomain,
    provider: normalizeProvider(input.provider),
    region: normalizeRegion(input.region),
    status_code: statusCode,
    resolved_product_page: resolved,
    trigger,
    operation,
    error_type: errorType,
  };

  try {
    recordMetric("looktag.shop.search_requests", 1, {
      type: "counter",
      attributes: labels,
    });
    recordMetric("looktag.shop.search_results", safeResultCount, {
      type: "histogram",
      attributes: labels,
    });
    recordMetric("looktag.shop.search_duration", safeDurationMs, {
      type: "histogram",
      unit: "ms",
      attributes: labels,
    });
    emitLog(resolved ? "INFO" : "WARN", "shop_probe_result", {
      attributes: {
        ...labels,
        result_count: safeResultCount,
        duration_ms: safeDurationMs,
      },
    });
  } catch {
    /* telemetry must never break search or page parsing */
  }

  captureShopPosthog(labels, safeResultCount, safeDurationMs, input.env, input.fetchImpl);
  return labels;
}

export type SearchDropReason = "not_pdp" | "region" | "unknown_shop";

/** Filter-stage counters plus a WARN when a search keeps zero offers. Never throws. */
export function recordSearchStage(input: {
  mode: "max-recall" | "quota";
  rawHits: number;
  dropped: { url: string; reason: SearchDropReason }[];
  query: string;
  offerCount: number;
}): void {
  try {
    const mode = input.mode === "quota" ? "quota" : "max-recall";
    const rawHits = Number.isFinite(input.rawHits) ? Math.max(0, Math.round(input.rawHits)) : 0;
    recordMetric("looktag.search.raw_hits", rawHits, {
      type: "histogram",
      attributes: { mode },
    });
    recordMetric("looktag.search.mode", 1, {
      type: "counter",
      attributes: { mode },
    });
    const counts: Record<SearchDropReason, number> = { not_pdp: 0, region: 0, unknown_shop: 0 };
    for (const row of input.dropped) {
      if (row.reason in counts) counts[row.reason] += 1;
    }
    for (const reason of ["not_pdp", "region", "unknown_shop"] as const) {
      if (counts[reason] === 0) continue;
      recordMetric("looktag.search.dropped", counts[reason], {
        type: "counter",
        attributes: { reason, mode },
      });
    }
    if (input.offerCount > 0) return;
    const attributes: Record<string, string | number> = {
      mode,
      query: input.query.trim().slice(0, 180),
      raw_hits: rawHits,
    };
    input.dropped.slice(0, 3).forEach((row, index) => {
      attributes[`dropped_url_${index + 1}`] = row.url.slice(0, 280);
      attributes[`dropped_reason_${index + 1}`] = row.reason;
    });
    emitLog("WARN", "shop_search_empty", { attributes });
  } catch {
    /* telemetry must never break search */
  }
}
