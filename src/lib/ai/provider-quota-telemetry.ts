/**
 * Server-side quota telemetry for Brave Search and Gemini.
 * Emits OTLP metrics + structured logs via Looktag's observability runtime.
 *
 * Strictly no PII: never log query text, user IDs, emails, IPs, or API keys.
 * Labels stay low-cardinality.
 */

import { emitLog, recordMetric } from "../observability/runtime.ts";

export type QuotaProvider = "brave" | "gemini";
export type QuotaTrigger = "user" | "canary";
export type QuotaErrorCode =
  | "none"
  | "RATE_LIMITED"
  | "QUOTA_LIMITED"
  | "SPEND_LIMIT_402"
  | "RESOURCE_EXHAUSTED"
  | "other";
export type QuotaWindow = "second" | "monthly";
export type TokenDirection = "input" | "output";

export const PROVIDER_REQUESTS_METRIC = "looktag.provider.requests";
export const PROVIDER_QUOTA_ERRORS_METRIC = "looktag.provider.quota_errors";
export const PROVIDER_QUOTA_REMAINING_METRIC = "looktag.provider.quota_remaining";
export const PROVIDER_QUOTA_LIMIT_METRIC = "looktag.provider.quota_limit";
export const PROVIDER_TOKENS_METRIC = "looktag.provider.tokens";
export const PROVIDER_QUOTA_ERROR_LOG = "provider_quota_error";

const VALID_PROVIDERS = new Set<QuotaProvider>(["brave", "gemini"]);
const VALID_ERROR_CODES = new Set<QuotaErrorCode>([
  "none",
  "RATE_LIMITED",
  "QUOTA_LIMITED",
  "SPEND_LIMIT_402",
  "RESOURCE_EXHAUSTED",
  "other",
]);
const QUOTA_ERROR_CODES = new Set<QuotaErrorCode>([
  "RATE_LIMITED",
  "QUOTA_LIMITED",
  "SPEND_LIMIT_402",
  "RESOURCE_EXHAUSTED",
]);
const MODEL_RE = /^[a-zA-Z0-9._-]{1,64}$/;
const OPERATION_RE = /^[a-z][a-z0-9_]{0,31}$/;
const QUOTA_METRIC_RE = /^[a-zA-Z0-9._:/-]{1,80}$/;

export type ProviderQuotaLabels = {
  provider: QuotaProvider;
  model: string;
  operation: string;
  status_code: string;
  error_code: QuotaErrorCode;
  trigger: QuotaTrigger;
};

export type BraveRateLimitSnapshot = {
  remainingSecond?: number;
  remainingMonthly?: number;
  limitSecond?: number;
  limitMonthly?: number;
  resetSecond?: number;
  resetMonthly?: number;
  retryAfterS?: number;
};

export type ProviderQuotaInput = {
  provider: QuotaProvider | string;
  model?: string;
  operation: string;
  status?: number;
  statusCode?: string;
  errorCode?: QuotaErrorCode;
  trigger?: QuotaTrigger;
  timedOut?: boolean;
  quotaMetric?: string;
  retryAfterS?: number;
  resetS?: number;
  remaining?: Partial<Record<QuotaWindow, number>>;
  limit?: Partial<Record<QuotaWindow, number>>;
  inputTokens?: number;
  outputTokens?: number;
};

function normalizeProvider(provider: string | undefined): QuotaProvider | null {
  const clean = (provider ?? "").trim().toLowerCase();
  return VALID_PROVIDERS.has(clean as QuotaProvider) ? (clean as QuotaProvider) : null;
}

function normalizeModel(provider: QuotaProvider, model: string | undefined): string {
  if (provider === "brave") return "search";
  const clean = (model ?? "").trim();
  return MODEL_RE.test(clean) ? clean : "unknown";
}

function normalizeOperation(operation: string | undefined): string {
  const clean = (operation ?? "").trim().toLowerCase();
  return OPERATION_RE.test(clean) ? clean : "unknown";
}

function normalizeTrigger(trigger: QuotaTrigger | undefined): QuotaTrigger {
  return trigger === "canary" ? "canary" : "user";
}

function normalizeErrorCode(code: QuotaErrorCode | undefined): QuotaErrorCode {
  return code && VALID_ERROR_CODES.has(code) ? code : "other";
}

function normalizeQuotaMetric(metric: string | undefined): string {
  const clean = (metric ?? "").trim();
  if (!clean) return "unknown";
  const tail = clean.includes("/") ? clean.slice(clean.lastIndexOf("/") + 1) : clean;
  const safe = tail.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  return QUOTA_METRIC_RE.test(safe) ? safe : "unknown";
}

function finiteNonNegative(value: number | undefined): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return Math.max(0, value);
}

function finiteCount(value: number | undefined): number | undefined {
  const n = finiteNonNegative(value);
  return n === undefined ? undefined : Math.round(n);
}

/** Bucket HTTP status into a low-cardinality label. */
export function bucketProviderStatusCode(input: {
  status?: number;
  statusCode?: string;
  timedOut?: boolean;
}): string {
  if (input.timedOut) return "timeout";
  if (typeof input.statusCode === "string" && input.statusCode.trim()) {
    const clean = input.statusCode.trim().toLowerCase();
    if (
      clean === "timeout" ||
      clean === "other" ||
      clean === "5xx" ||
      /^\d{3}$/.test(clean)
    ) {
      return clean;
    }
  }
  const status = input.status;
  if (typeof status === "number" && Number.isFinite(status)) {
    if (status >= 500 && status <= 599) return "5xx";
    if (status >= 100 && status <= 599) return String(Math.round(status));
  }
  return "other";
}

export function classifyBraveQuotaError(input: {
  status?: number;
  remainingMonthly?: number;
}): QuotaErrorCode {
  if (input.status === 402) return "SPEND_LIMIT_402";
  if (input.status === 429) {
    if (input.remainingMonthly === 0) return "QUOTA_LIMITED";
    return "RATE_LIMITED";
  }
  if (typeof input.status === "number" && input.status >= 200 && input.status < 300) return "none";
  if (typeof input.status === "number") return "other";
  return "other";
}

export function classifyGeminiQuotaError(status?: number): QuotaErrorCode {
  if (status === 429) return "RESOURCE_EXHAUSTED";
  if (typeof status === "number" && status >= 200 && status < 300) return "none";
  if (typeof status === "number") return "other";
  return "other";
}

function parseCsvNumbers(header: string | null): number[] {
  if (!header) return [];
  return header.split(",").map((part) => {
    const n = Number(part.trim());
    return Number.isFinite(n) ? n : Number.NaN;
  });
}

/** Parse Retry-After as seconds. Integer delta-seconds only; HTTP-dates become a delta from now. */
export function parseRetryAfterSeconds(header: string | null, nowMs = Date.now()): number | undefined {
  if (!header) return undefined;
  const trimmed = header.trim();
  if (!trimmed) return undefined;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : undefined;
  }
  const when = Date.parse(trimmed);
  if (!Number.isFinite(when)) return undefined;
  return Math.max(0, Math.round((when - nowMs) / 1000));
}

/**
 * Brave returns comma-separated windows: first is per-second, second is monthly.
 * A single value is treated as the monthly window.
 */
export function parseBraveRateLimitHeaders(headers: {
  get(name: string): string | null;
}): BraveRateLimitSnapshot {
  const remaining = parseCsvNumbers(headers.get("x-ratelimit-remaining"));
  const limit = parseCsvNumbers(headers.get("x-ratelimit-limit"));
  const reset = parseCsvNumbers(headers.get("x-ratelimit-reset"));
  const snapshot: BraveRateLimitSnapshot = {
    retryAfterS: parseRetryAfterSeconds(headers.get("retry-after")),
  };

  const assignWindow = (
    values: number[],
    secondKey: "remainingSecond" | "limitSecond" | "resetSecond",
    monthlyKey: "remainingMonthly" | "limitMonthly" | "resetMonthly",
  ) => {
    if (values.length >= 2) {
      if (Number.isFinite(values[0])) snapshot[secondKey] = values[0];
      if (Number.isFinite(values[1])) snapshot[monthlyKey] = values[1];
      return;
    }
    if (values.length === 1 && Number.isFinite(values[0])) snapshot[monthlyKey] = values[0];
  };

  assignWindow(remaining, "remainingSecond", "remainingMonthly");
  assignWindow(limit, "limitSecond", "limitMonthly");
  assignWindow(reset, "resetSecond", "resetMonthly");
  return snapshot;
}

export function braveResetSeconds(
  snapshot: BraveRateLimitSnapshot,
  errorCode: QuotaErrorCode,
): number | undefined {
  if (errorCode === "RATE_LIMITED") return finiteNonNegative(snapshot.resetSecond);
  return finiteNonNegative(snapshot.resetMonthly) ?? finiteNonNegative(snapshot.resetSecond);
}

function windowsFromSnapshot(
  snapshot: BraveRateLimitSnapshot,
): { remaining: Partial<Record<QuotaWindow, number>>; limit: Partial<Record<QuotaWindow, number>> } {
  const remaining: Partial<Record<QuotaWindow, number>> = {};
  const limit: Partial<Record<QuotaWindow, number>> = {};
  if (snapshot.remainingSecond !== undefined) remaining.second = snapshot.remainingSecond;
  if (snapshot.remainingMonthly !== undefined) remaining.monthly = snapshot.remainingMonthly;
  if (snapshot.limitSecond !== undefined) limit.second = snapshot.limitSecond;
  if (snapshot.limitMonthly !== undefined) limit.monthly = snapshot.limitMonthly;
  return { remaining, limit };
}

export function braveQuotaTelemetryFields(snapshot: BraveRateLimitSnapshot): {
  remaining: Partial<Record<QuotaWindow, number>>;
  limit: Partial<Record<QuotaWindow, number>>;
  retryAfterS?: number;
} {
  return {
    ...windowsFromSnapshot(snapshot),
    retryAfterS: snapshot.retryAfterS,
  };
}

function emitGauge(
  name: string,
  value: number | undefined,
  labels: ProviderQuotaLabels,
  window: QuotaWindow,
): void {
  const safe = finiteNonNegative(value);
  if (safe === undefined) return;
  recordMetric(name, safe, {
    type: "gauge",
    attributes: { ...labels, window },
  });
}

/**
 * Record one Brave or Gemini provider call.
 * Never throws.
 */
export function recordProviderQuota(input: ProviderQuotaInput): ProviderQuotaLabels | null {
  try {
    const provider = normalizeProvider(input.provider);
    if (!provider) return null;

    const statusCode = bucketProviderStatusCode({
      status: input.status,
      statusCode: input.statusCode,
      timedOut: input.timedOut,
    });
    const errorCode = normalizeErrorCode(
      input.errorCode ??
        (provider === "brave"
          ? classifyBraveQuotaError({
              status: input.status,
              remainingMonthly: input.remaining?.monthly,
            })
          : classifyGeminiQuotaError(input.status)),
    );
    const labels: ProviderQuotaLabels = {
      provider,
      model: normalizeModel(provider, input.model),
      operation: normalizeOperation(input.operation),
      status_code: statusCode,
      error_code: errorCode,
      trigger: normalizeTrigger(input.trigger),
    };

    recordMetric(PROVIDER_REQUESTS_METRIC, 1, {
      type: "counter",
      attributes: labels,
    });

    if (QUOTA_ERROR_CODES.has(errorCode)) {
      const errorAttributes: Record<string, string> = { ...labels };
      if (provider === "gemini") {
        errorAttributes.quota_metric = normalizeQuotaMetric(input.quotaMetric);
      }
      recordMetric(PROVIDER_QUOTA_ERRORS_METRIC, 1, {
        type: "counter",
        attributes: errorAttributes,
      });
    }

    if (provider === "brave") {
      emitGauge(PROVIDER_QUOTA_REMAINING_METRIC, input.remaining?.second, labels, "second");
      emitGauge(PROVIDER_QUOTA_REMAINING_METRIC, input.remaining?.monthly, labels, "monthly");
      emitGauge(PROVIDER_QUOTA_LIMIT_METRIC, input.limit?.second, labels, "second");
      emitGauge(PROVIDER_QUOTA_LIMIT_METRIC, input.limit?.monthly, labels, "monthly");
    }

    if (provider === "gemini") {
      const inputTokens = finiteCount(input.inputTokens);
      const outputTokens = finiteCount(input.outputTokens);
      if (inputTokens !== undefined) {
        recordMetric(PROVIDER_TOKENS_METRIC, inputTokens, {
          type: "counter",
          attributes: { ...labels, direction: "input" },
        });
      }
      if (outputTokens !== undefined) {
        recordMetric(PROVIDER_TOKENS_METRIC, outputTokens, {
          type: "counter",
          attributes: { ...labels, direction: "output" },
        });
      }
    }

    const status = input.status;
    if (status === 429 || status === 402) {
      const retryAfter = finiteNonNegative(input.retryAfterS);
      const resetS = finiteNonNegative(input.resetS);
      emitLog("WARN", PROVIDER_QUOTA_ERROR_LOG, {
        attributes: {
          ...labels,
          quota_metric: provider === "gemini" ? normalizeQuotaMetric(input.quotaMetric) : "none",
          retry_after_s: retryAfter ?? 0,
          reset_s: resetS ?? 0,
        },
      });
    }

    return labels;
  } catch {
    /* telemetry must never break search or vision requests */
    return null;
  }
}
