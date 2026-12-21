import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { TelemetrySignal } from "../../observability/model.ts";
import { flushSignals, setTelemetrySink } from "../../observability/runtime.ts";
import { PROVIDER_QUOTA_ERROR_LOG } from "../../ai/provider-quota-telemetry.ts";
import { search, searchWithMeta } from "./brave.ts";

const originalFetch = globalThis.fetch;
const region = { id: "DE", name: "Germany" };

afterEach(async () => {
  globalThis.fetch = originalFetch;
  await flushSignals();
  setTelemetrySink(null);
});

function jsonResponse(status: number, body: unknown, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

describe("brave searchWithMeta quota handling", () => {
  it("parses rate-limit headers on success and keeps search() returning hits", async () => {
    const captured: TelemetrySignal[] = [];
    setTelemetrySink((signals) => {
      captured.push(...signals);
    });
    globalThis.fetch = (async () =>
      jsonResponse(
        200,
        { web: { results: [{ url: "https://www.zalando.de/coat.html", title: "Coat" }] } },
        {
          "X-RateLimit-Remaining": "1, 640",
          "X-RateLimit-Limit": "1, 1000",
          "X-RateLimit-Reset": "1, 10000",
        },
      )) as typeof fetch;

    const outcome = await searchWithMeta("wool coat", region, ["zalando.de"], "brave-key", {
      trigger: "user",
    });
    const hits = await search("wool coat", region, ["zalando.de"], "brave-key");
    await flushSignals();

    assert.equal(outcome.status, 200);
    assert.equal(outcome.hits[0]?.url, "https://www.zalando.de/coat.html");
    assert.equal(hits.length, 1);

    const remaining = captured
      .filter((s) => s.kind === "metric")
      .filter((s) => s.name === "looktag.provider.quota_remaining");
    assert.equal(remaining.find((m) => m.attributes.window === "monthly")?.value, 640);
    assert.equal(
      captured.some((s) => s.kind === "log" && s.body === PROVIDER_QUOTA_ERROR_LOG),
      false,
    );
  });

  it("classifies HTTP 429 with monthly remaining as RATE_LIMITED and still returns empty hits", async () => {
    const captured: TelemetrySignal[] = [];
    setTelemetrySink((signals) => {
      captured.push(...signals);
    });
    globalThis.fetch = (async () =>
      new Response("rate limited", {
        status: 429,
        headers: {
          "X-RateLimit-Remaining": "0, 12",
          "X-RateLimit-Limit": "1, 1000",
          "X-RateLimit-Reset": "1, 50",
          "Retry-After": "1",
        },
      })) as typeof fetch;

    const outcome = await searchWithMeta("wool coat", region, ["zalando.de"], "brave-key");
    await flushSignals();

    assert.deepEqual(outcome.hits, []);
    assert.equal(outcome.status, 429);
    const log = captured.find((s) => s.kind === "log" && s.body === PROVIDER_QUOTA_ERROR_LOG);
    assert.equal(log?.attributes.error_code, "RATE_LIMITED");
    assert.equal(log?.attributes.retry_after_s, 1);
    assert.equal(JSON.stringify(captured).includes("wool coat"), false);
    assert.equal(JSON.stringify(captured).includes("brave-key"), false);
  });

  it("classifies HTTP 429 with monthly remaining 0 as QUOTA_LIMITED", async () => {
    const captured: TelemetrySignal[] = [];
    setTelemetrySink((signals) => {
      captured.push(...signals);
    });
    globalThis.fetch = (async () =>
      new Response("quota", {
        status: 429,
        headers: { "X-RateLimit-Remaining": "1, 0", "X-RateLimit-Reset": "1, 999" },
      })) as typeof fetch;

    const outcome = await searchWithMeta("wool coat", region, ["zalando.de"], "brave-key", {
      trigger: "canary",
    });
    await flushSignals();

    assert.equal(outcome.status, 429);
    const log = captured.find((s) => s.kind === "log" && s.body === PROVIDER_QUOTA_ERROR_LOG);
    assert.equal(log?.attributes.error_code, "QUOTA_LIMITED");
    assert.equal(log?.attributes.trigger, "canary");
    assert.equal(log?.attributes.reset_s, 999);
  });

  it("classifies HTTP 402 as SPEND_LIMIT_402", async () => {
    const captured: TelemetrySignal[] = [];
    setTelemetrySink((signals) => {
      captured.push(...signals);
    });
    globalThis.fetch = (async () => new Response("payment required", { status: 402 })) as typeof fetch;

    const outcome = await searchWithMeta("wool coat", region, ["zalando.de"], "brave-key");
    await flushSignals();

    assert.equal(outcome.status, 402);
    assert.deepEqual(outcome.hits, []);
    const log = captured.find((s) => s.kind === "log" && s.body === PROVIDER_QUOTA_ERROR_LOG);
    assert.equal(log?.attributes.error_code, "SPEND_LIMIT_402");
    assert.equal(log?.attributes.status_code, "402");
  });

  it("skips the network when the key or domains are missing", async () => {
    let called = 0;
    globalThis.fetch = (async () => {
      called += 1;
      return new Response("nope", { status: 500 });
    }) as typeof fetch;
    assert.deepEqual(await searchWithMeta("q", region, ["zalando.de"], ""), { hits: [] });
    assert.deepEqual(await searchWithMeta("q", region, [], "brave-key"), { hits: [] });
    assert.equal(called, 0);
  });
});
