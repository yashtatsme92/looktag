import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { TelemetrySignal } from "../observability/model.ts";
import { flushSignals, setTelemetrySink } from "../observability/runtime.ts";
import {
  PROVIDER_QUOTA_ERROR_LOG,
  PROVIDER_QUOTA_ERRORS_METRIC,
  PROVIDER_QUOTA_LIMIT_METRIC,
  PROVIDER_QUOTA_REMAINING_METRIC,
  PROVIDER_REQUESTS_METRIC,
  PROVIDER_TOKENS_METRIC,
  classifyBraveQuotaError,
  parseBraveRateLimitHeaders,
  parseRetryAfterSeconds,
  recordProviderQuota,
} from "./provider-quota-telemetry.ts";

afterEach(async () => {
  setTelemetrySink(null);
  await flushSignals();
});

function capture(): TelemetrySignal[] {
  const captured: TelemetrySignal[] = [];
  setTelemetrySink((signals) => {
    captured.push(...signals);
  });
  return captured;
}

describe("parseBraveRateLimitHeaders", () => {
  it("parses comma-separated remaining, limit, reset, and Retry-After", () => {
    const headers = new Headers({
      "X-RateLimit-Remaining": "1, 42",
      "X-RateLimit-Limit": "1, 1000",
      "X-RateLimit-Reset": "1, 86400",
      "Retry-After": "7",
    });
    assert.deepEqual(parseBraveRateLimitHeaders(headers), {
      remainingSecond: 1,
      remainingMonthly: 42,
      limitSecond: 1,
      limitMonthly: 1000,
      resetSecond: 1,
      resetMonthly: 86400,
      retryAfterS: 7,
    });
  });

  it("treats a single remaining value as the monthly window", () => {
    const headers = new Headers({ "X-RateLimit-Remaining": "9" });
    const snapshot = parseBraveRateLimitHeaders(headers);
    assert.equal(snapshot.remainingMonthly, 9);
    assert.equal(snapshot.remainingSecond, undefined);
  });
});

describe("classifyBraveQuotaError", () => {
  it("separates 402 spend limits from 429 rate and monthly quota limits", () => {
    assert.equal(classifyBraveQuotaError({ status: 402 }), "SPEND_LIMIT_402");
    assert.equal(classifyBraveQuotaError({ status: 429, remainingMonthly: 12 }), "RATE_LIMITED");
    assert.equal(classifyBraveQuotaError({ status: 429, remainingMonthly: 0 }), "QUOTA_LIMITED");
    assert.equal(classifyBraveQuotaError({ status: 200 }), "none");
    assert.equal(classifyBraveQuotaError({ status: 500 }), "other");
  });
});

describe("parseRetryAfterSeconds", () => {
  it("parses delta-seconds and HTTP dates", () => {
    assert.equal(parseRetryAfterSeconds("15"), 15);
    const now = Date.parse("2026-12-21T00:00:00Z");
    assert.equal(parseRetryAfterSeconds("Mon, 21 Dec 2026 00:00:09 GMT", now), 9);
    assert.equal(parseRetryAfterSeconds(null), undefined);
  });
});

describe("recordProviderQuota", () => {
  it("emits Brave request, remaining, and limit metrics with low-cardinality labels", async () => {
    const captured = capture();
    const labels = recordProviderQuota({
      provider: "brave",
      model: "search",
      operation: "search",
      status: 200,
      errorCode: "none",
      trigger: "user",
      remaining: { second: 1, monthly: 800 },
      limit: { second: 1, monthly: 1000 },
    });
    await flushSignals();

    assert.deepEqual(labels, {
      provider: "brave",
      model: "search",
      operation: "search",
      status_code: "200",
      error_code: "none",
      trigger: "user",
    });

    const metrics = captured.filter((s) => s.kind === "metric");
    const requests = metrics.find((m) => m.name === PROVIDER_REQUESTS_METRIC);
    assert.equal(requests?.type, "counter");
    assert.equal(requests?.value, 1);
    assert.equal(requests?.attributes.provider, "brave");
    assert.equal(requests?.attributes.model, "search");
    assert.equal("query" in (requests?.attributes ?? {}), false);

    const remaining = metrics.filter((m) => m.name === PROVIDER_QUOTA_REMAINING_METRIC);
    assert.equal(remaining.length, 2);
    assert.equal(remaining.find((m) => m.attributes.window === "second")?.value, 1);
    assert.equal(remaining.find((m) => m.attributes.window === "monthly")?.value, 800);
    assert.equal(remaining[0]?.type, "gauge");

    const limits = metrics.filter((m) => m.name === PROVIDER_QUOTA_LIMIT_METRIC);
    assert.equal(limits.find((m) => m.attributes.window === "monthly")?.value, 1000);
    assert.equal(captured.filter((s) => s.kind === "log").length, 0);
  });

  it("logs WARN provider_quota_error on Brave 429 and 402 without query text or keys", async () => {
    const captured = capture();
    recordProviderQuota({
      provider: "brave",
      operation: "search",
      status: 429,
      errorCode: "QUOTA_LIMITED",
      trigger: "canary",
      remaining: { monthly: 0 },
      retryAfterS: 30,
      resetS: 120,
    });
    recordProviderQuota({
      provider: "brave",
      operation: "search",
      status: 402,
      errorCode: "SPEND_LIMIT_402",
      trigger: "user",
    });
    await flushSignals();

    const logs = captured.filter((s) => s.kind === "log");
    assert.equal(logs.length, 2);
    assert.equal(logs[0]?.severity, "WARN");
    assert.equal(logs[0]?.body, PROVIDER_QUOTA_ERROR_LOG);
    assert.equal(logs[0]?.attributes.error_code, "QUOTA_LIMITED");
    assert.equal(logs[0]?.attributes.trigger, "canary");
    assert.equal(logs[0]?.attributes.retry_after_s, 30);
    assert.equal(logs[0]?.attributes.reset_s, 120);
    assert.equal(logs[1]?.attributes.error_code, "SPEND_LIMIT_402");
    assert.equal(logs[1]?.attributes.status_code, "402");

    const errors = captured.filter(
      (s) => s.kind === "metric" && s.name === PROVIDER_QUOTA_ERRORS_METRIC,
    );
    assert.equal(errors.length, 2);
    const serialized = JSON.stringify(captured);
    assert.equal(serialized.includes("wool trench"), false);
    assert.equal(serialized.includes("brave-test-key"), false);
  });

  it("emits Gemini token counters and RESOURCE_EXHAUSTED quota_metric", async () => {
    const captured = capture();
    recordProviderQuota({
      provider: "gemini",
      model: "gemini-3.5-flash-lite",
      operation: "describe_image",
      status: 200,
      errorCode: "none",
      inputTokens: 120,
      outputTokens: 40,
    });
    recordProviderQuota({
      provider: "gemini",
      model: "gemini-3.5-flash-lite",
      operation: "describe_image",
      status: 429,
      errorCode: "RESOURCE_EXHAUSTED",
      quotaMetric: "projects/demo/metrics/generate_content_free_tier_requests",
      retryAfterS: 12,
    });
    await flushSignals();

    const tokens = captured.filter((s) => s.kind === "metric").filter((s) => s.name === PROVIDER_TOKENS_METRIC);
    assert.equal(tokens.length, 2);
    assert.equal(tokens.find((m) => m.attributes.direction === "input")?.value, 120);
    assert.equal(tokens.find((m) => m.attributes.direction === "output")?.value, 40);

    const quotaError = captured.find(
      (s) => s.kind === "metric" && s.name === PROVIDER_QUOTA_ERRORS_METRIC,
    );
    assert.equal(quotaError?.attributes.error_code, "RESOURCE_EXHAUSTED");
    assert.equal(quotaError?.attributes.quota_metric, "generate_content_free_tier_requests");
    assert.equal(quotaError?.attributes.model, "gemini-3.5-flash-lite");

    const log = captured.find((s) => s.kind === "log");
    assert.equal(log?.body, PROVIDER_QUOTA_ERROR_LOG);
    assert.equal(log?.attributes.quota_metric, "generate_content_free_tier_requests");
    assert.equal(log?.attributes.retry_after_s, 12);
  });

  it("never throws when the telemetry runtime fails", () => {
    setTelemetrySink(() => {
      throw new Error("collector down");
    });
    assert.doesNotThrow(() => {
      recordProviderQuota({
        provider: "brave",
        operation: "search",
        status: 429,
        errorCode: "RATE_LIMITED",
      });
    });
    setTelemetrySink(null);
  });
});
