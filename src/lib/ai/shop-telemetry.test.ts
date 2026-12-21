import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { TelemetrySignal } from "../observability/model.ts";
import { flushSignals, setTelemetrySink } from "../observability/runtime.ts";
import {
  POSTHOG_EU_CAPTURE_URL,
  SHOP_SEARCH_CHECKED_EVENT,
  bucketStatusCode,
  flushShopTelemetry,
  isValidShopHostname,
  normalizeRetailerDomain,
  recordShopProbe,
} from "./shop-telemetry.ts";

afterEach(async () => {
  await flushSignals();
  await flushShopTelemetry();
  setTelemetrySink(null);
});

describe("normalizeRetailerDomain & isValidShopHostname", () => {
  it("normalizes lowercase hostnames and strips www. for DE, IN, and arbitrary shops", () => {
    assert.equal(normalizeRetailerDomain("https://WWW.Zalando.DE/coat-123.html?size=M"), "zalando.de");
    assert.equal(normalizeRetailerDomain("www.Myntra.com"), "myntra.com");
    assert.equal(normalizeRetailerDomain("biba.in"), "biba.in");
    assert.equal(normalizeRetailerDomain("https://www.perniaspopupshop.com/kurta"), "perniaspopupshop.com");
    assert.equal(normalizeRetailerDomain("rubans.in."), "rubans.in");
    assert.equal(isValidShopHostname("nykaafashion.com"), true);
    assert.equal(isValidShopHostname("tatacliq.com"), true);
  });

  it("rejects invalid hostnames, IPs, paths, and non-http URLs", () => {
    assert.equal(normalizeRetailerDomain(""), null);
    assert.equal(normalizeRetailerDomain("localhost"), null);
    assert.equal(normalizeRetailerDomain("127.0.0.1"), null);
    assert.equal(normalizeRetailerDomain("javascript:alert(1)"), null);
    assert.equal(normalizeRetailerDomain("zalando.de/path"), null);
    assert.equal(normalizeRetailerDomain("bad host.com"), null);
    assert.equal(isValidShopHostname("192.168.1.1"), false);
  });
});

describe("bucketStatusCode", () => {
  it("buckets HTTP status codes and timeout errors into bounded values", () => {
    assert.equal(bucketStatusCode({ status: 200 }), "200");
    assert.equal(bucketStatusCode({ status: 204 }), "200");
    assert.equal(bucketStatusCode({ status: 403 }), "403");
    assert.equal(bucketStatusCode({ status: 429 }), "429");
    assert.equal(bucketStatusCode({ status: 500 }), "5xx");
    assert.equal(bucketStatusCode({ status: 503 }), "5xx");
    assert.equal(bucketStatusCode({ status: 404 }), "other");
    assert.equal(bucketStatusCode({ timedOut: true }), "timeout");
    const timeoutErr = Object.assign(new Error("The operation was aborted"), { name: "TimeoutError" });
    assert.equal(bucketStatusCode({ error: timeoutErr }), "timeout");
    const abortErr = Object.assign(new Error("Aborted"), { name: "AbortError" });
    assert.equal(bucketStatusCode({ error: abortErr }), "timeout");
    assert.equal(bucketStatusCode({ error: new Error("ECONNRESET") }), "other");
  });
});

describe("recordShopProbe", () => {
  it("emits OTLP metrics and INFO log on resolved probe with retailer_domain & trigger (no PII)", async () => {
    const captured: TelemetrySignal[] = [];
    setTelemetrySink((signals) => {
      captured.push(...signals);
    });

    const labels = recordShopProbe({
      retailerDomain: "https://www.Zara.com/de/en/blazer-p12345.html?user=secret@example.com",
      provider: "brave",
      region: "de",
      status: 200,
      resolvedProductPage: true,
      trigger: "user",
      operation: "search",
      resultCount: 3,
      durationMs: 412,
      env: {},
    });

    await flushSignals();

    assert.deepEqual(labels, {
      retailer_domain: "zara.com",
      provider: "brave",
      region: "DE",
      status_code: "200",
      resolved_product_page: true,
      trigger: "user",
      operation: "search",
      error_type: "none",
    });

    const metrics = captured.filter((s) => s.kind === "metric");
    const logs = captured.filter((s) => s.kind === "log");
    assert.equal(metrics.length, 3);
    assert.equal(logs.length, 1);

    const reqMetric = metrics.find((m) => m.name === "looktag.shop.search_requests");
    const resMetric = metrics.find((m) => m.name === "looktag.shop.search_results");
    const durMetric = metrics.find((m) => m.name === "looktag.shop.search_duration");

    assert.equal(reqMetric?.type, "counter");
    assert.equal(reqMetric?.value, 1);
    assert.equal(resMetric?.type, "histogram");
    assert.equal(resMetric?.value, 3);
    assert.equal(durMetric?.type, "histogram");
    assert.equal(durMetric?.value, 412);
    assert.equal(durMetric?.unit, "ms");

    assert.equal(reqMetric?.attributes.retailer_domain, "zara.com");
    assert.equal(reqMetric?.attributes.trigger, "user");
    assert.equal("shop_domain" in (reqMetric?.attributes ?? {}), false);
    assert.equal("source" in (reqMetric?.attributes ?? {}), false);

    const log = logs[0]!;
    assert.equal(log.severity, "INFO");
    assert.equal(log.body, "shop_probe_result");
    assert.equal(log.attributes.retailer_domain, "zara.com");
    assert.equal(log.attributes.trigger, "user");
    assert.equal(log.attributes.result_count, 3);
    assert.equal(log.attributes.duration_ms, 412);
    // No PII or full URL leaked
    assert.equal(JSON.stringify(log).includes("secret@example.com"), false);
    assert.equal(JSON.stringify(log).includes("blazer-p12345"), false);
  });

  it("emits WARN log on unresolved/blocked probes", async () => {
    const captured: TelemetrySignal[] = [];
    setTelemetrySink((signals) => {
      captured.push(...signals);
    });

    recordShopProbe({
      retailerDomain: "myntra.com",
      provider: "direct",
      region: "IN",
      status: 403,
      resolvedProductPage: false,
      trigger: "canary",
      operation: "link_parse",
      resultCount: 0,
      durationMs: 180,
      env: {},
    });

    await flushSignals();
    const log = captured.find((s) => s.kind === "log");
    assert.equal(log?.severity, "WARN");
    assert.equal(log?.attributes.retailer_domain, "myntra.com");
    assert.equal(log?.attributes.region, "IN");
    assert.equal(log?.attributes.status_code, "403");
    assert.equal(log?.attributes.error_type, "blocked");
    assert.equal(log?.attributes.trigger, "canary");
    assert.equal(log?.attributes.operation, "link_parse");
  });

  it("sends PostHog capture with POSTHOG_API_KEY, VITE_POSTHOG_KEY fallback, and skips when unset", async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    const mockFetch: typeof fetch = async (url, init) => {
      requests.push({ url: String(url), init });
      return new Response("{}", { status: 200 });
    };

    // 1. Unset -> skips cleanly
    recordShopProbe({
      retailerDomain: "cos.com",
      provider: "brave",
      region: "DE",
      status: 200,
      resolvedProductPage: true,
      trigger: "user",
      operation: "search",
      resultCount: 1,
      durationMs: 100,
      env: {},
      fetchImpl: mockFetch,
    });
    await flushShopTelemetry();
    assert.equal(requests.length, 0);

    // 2. VITE_POSTHOG_KEY fallback + user trigger
    recordShopProbe({
      retailerDomain: "cos.com",
      provider: "brave",
      region: "DE",
      status: 200,
      resolvedProductPage: true,
      trigger: "user",
      operation: "search",
      resultCount: 2,
      durationMs: 250,
      env: { VITE_POSTHOG_KEY: "phc_vite_fallback" },
      fetchImpl: mockFetch,
    });
    await flushShopTelemetry();
    assert.equal(requests.length, 1);
    assert.equal(requests[0]!.url, POSTHOG_EU_CAPTURE_URL);
    assert.equal(requests[0]!.init?.method, "POST");
    assert.ok(requests[0]!.init?.signal instanceof AbortSignal);

    const body1 = JSON.parse(String(requests[0]!.init?.body));
    assert.equal(body1.api_key, "phc_vite_fallback");
    assert.equal(body1.event, SHOP_SEARCH_CHECKED_EVENT);
    assert.equal(body1.distinct_id, "system:shop-telemetry");
    assert.equal(body1.properties.retailer_domain, "cos.com");
    assert.equal(body1.properties.trigger, "user");
    assert.equal("shop_domain" in body1.properties, false);
    assert.equal("source" in body1.properties, false);

    // 3. POSTHOG_API_KEY overrides VITE_POSTHOG_KEY + canary trigger
    recordShopProbe({
      retailerDomain: "biba.in",
      provider: "duckduckgo",
      region: "IN",
      status: 429,
      resolvedProductPage: false,
      trigger: "canary",
      operation: "search",
      resultCount: 0,
      durationMs: 90,
      env: { POSTHOG_API_KEY: "phc_server_key", VITE_POSTHOG_KEY: "phc_vite_fallback" },
      fetchImpl: mockFetch,
    });
    await flushShopTelemetry();
    assert.equal(requests.length, 2);
    const body2 = JSON.parse(String(requests[1]!.init?.body));
    assert.equal(body2.api_key, "phc_server_key");
    assert.equal(body2.distinct_id, "system:canary");
    assert.equal(body2.properties.retailer_domain, "biba.in");
    assert.equal(body2.properties.trigger, "canary");
    assert.equal(body2.properties.status_code, "429");
    assert.equal(body2.properties.error_type, "rate_limited");
  });

  it("swallows PostHog fetch errors and synchronous throws without blocking", async () => {
    const rejectingFetch: typeof fetch = async () => {
      throw new Error("network down");
    };
    const throwingFetch: typeof fetch = () => {
      throw new Error("sync boom");
    };

    assert.doesNotThrow(() => {
      recordShopProbe({
        retailerDomain: "zalando.de",
        provider: "direct",
        region: "DE",
        status: 500,
        resolvedProductPage: false,
        trigger: "user",
        operation: "link_parse",
        resultCount: 0,
        durationMs: 50,
        env: { POSTHOG_API_KEY: "phc_test" },
        fetchImpl: rejectingFetch,
      });
      recordShopProbe({
        retailerDomain: "zalando.de",
        provider: "direct",
        region: "DE",
        status: 500,
        resolvedProductPage: false,
        trigger: "user",
        operation: "link_parse",
        resultCount: 0,
        durationMs: 50,
        env: { POSTHOG_API_KEY: "phc_test" },
        fetchImpl: throwingFetch,
      });
    });
    await flushShopTelemetry();
  });
});
