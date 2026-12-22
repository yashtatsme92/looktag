import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { TelemetrySignal } from "../../observability/model.ts";
import { flushSignals, setTelemetrySink } from "../../observability/runtime.ts";
import { COPY } from "../../errors/copy.ts";
import { isAiUnavailableMessage } from "../../looks/find-pieces.ts";
import {
  describeImage,
  GEMINI_FLASH_LITE_MODEL,
  GEMINI_GENERATE_URL,
  PIECES_RESPONSE_SCHEMA,
  readGeminiApiKey,
  searchProducts,
  searchProductsWithMeta,
  toGeminiGenerateBody,
} from "./gemini.ts";
import {
  aiAvailable,
  describeImage as resolveDescribe,
  readAiApiKey,
  resolveAiProvider,
  searchProducts as resolveSearch,
} from "./index.ts";

const originalFetch = globalThis.fetch;
const envKeys = ["AI_PROVIDER", "GEMINI_API_KEY", "GOOGLE_API_KEY", "XAI_API_KEY"] as const;
const previousEnv: Record<string, string | undefined> = {};

function snapshotEnv() {
  for (const key of envKeys) previousEnv[key] = process.env[key];
}

function restoreEnv() {
  for (const key of envKeys) {
    if (previousEnv[key] === undefined) delete process.env[key];
    else process.env[key] = previousEnv[key];
  }
}

snapshotEnv();

afterEach(async () => {
  globalThis.fetch = originalFetch;
  restoreEnv();
  await flushSignals();
  setTelemetrySink(null);
});

const visionBody = {
  max_tokens: 900,
  response_format: { type: "json_object" },
  messages: [
    {
      role: "user",
      content: [
        { type: "image_url", image_url: { url: "data:image/jpeg;base64,abc123" } },
        { type: "text", text: "Return JSON only" },
      ],
    },
  ],
};

describe("readGeminiApiKey", () => {
  it("prefers GEMINI_API_KEY and falls back to GOOGLE_API_KEY", () => {
    assert.equal(readGeminiApiKey({ GEMINI_API_KEY: " gemini ", GOOGLE_API_KEY: "google" }), "gemini");
    assert.equal(readGeminiApiKey({ GOOGLE_API_KEY: " google " }), "google");
    assert.equal(readGeminiApiKey({}), "");
  });
});

describe("toGeminiGenerateBody", () => {
  it("translates the xAI-style vision body into Gemini contents and JSON mode", () => {
    const payload = toGeminiGenerateBody(visionBody);
    assert.deepEqual(payload.generationConfig, {
      maxOutputTokens: 900,
      responseMimeType: "application/json",
      thinkingConfig: { thinkingLevel: "MINIMAL" },
      responseSchema: PIECES_RESPONSE_SCHEMA,
    });
    const contents = payload.contents as { parts: unknown[] }[];
    assert.equal(contents.length, 1);
    assert.deepEqual(contents[0]?.parts[0], {
      inlineData: { mimeType: "image/jpeg", data: "abc123" },
    });
    assert.deepEqual(contents[0]?.parts[1], { text: "Return JSON only" });
  });

  it("keeps shop search on JSON mode without the pieces schema or thinking budget", () => {
    const payload = toGeminiGenerateBody({
      prompt: "buy coat",
      max_tokens: 400,
      response_format: { type: "json_object" },
    });
    assert.deepEqual(payload.generationConfig, {
      maxOutputTokens: 400,
      responseMimeType: "application/json",
    });
  });

  it("turns thinking off for a single-pin describe without forcing the pieces schema", () => {
    const payload = toGeminiGenerateBody({ ...visionBody, singlePiece: true });
    const config = payload.generationConfig as Record<string, unknown>;
    assert.deepEqual(config.thinkingConfig, { thinkingLevel: "MINIMAL" });
    assert.equal(config.responseMimeType, "application/json");
    assert.equal("responseSchema" in config, false);
  });
});

describe("gemini describeImage", () => {
  it("returns model text and records input/output tokens", async () => {
    const captured: TelemetrySignal[] = [];
    setTelemetrySink((signals) => {
      captured.push(...signals);
    });
    globalThis.fetch = (async (input, init) => {
      assert.equal(String(input), GEMINI_GENERATE_URL);
      assert.equal((init?.headers as Record<string, string>)["x-goog-api-key"], "gemini-key");
      const body = JSON.parse(String(init?.body)) as { contents: unknown[] };
      assert.equal(Array.isArray(body.contents), true);
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"items":[]}' }] } }],
          usageMetadata: { promptTokenCount: 88, candidatesTokenCount: 12 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as typeof fetch;

    const result = await describeImage("gemini-key", visionBody);
    await flushSignals();

    assert.deepEqual(result, { ok: true, text: '{"items":[]}', citations: [] });
    const tokens = captured.filter((s) => s.kind === "metric").filter((s) => s.name === "looktag.provider.tokens");
    assert.equal(tokens.find((m) => m.attributes.direction === "input")?.value, 88);
    assert.equal(tokens.find((m) => m.attributes.direction === "output")?.value, 12);
    assert.equal(tokens[0]?.attributes.model, GEMINI_FLASH_LITE_MODEL);
    assert.equal(JSON.stringify(captured).includes("gemini-key"), false);
    assert.equal(JSON.stringify(captured).includes("abc123"), false);
  });

  it("records 429 RESOURCE_EXHAUSTED with quota_metric and returns a shopper-safe error", async () => {
    const captured: TelemetrySignal[] = [];
    setTelemetrySink((signals) => {
      captured.push(...signals);
    });
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          error: {
            code: 429,
            status: "RESOURCE_EXHAUSTED",
            details: [
              {
                metadata: {
                  quota_metric: "generativelanguage.googleapis.com/generate_requests_per_model",
                },
              },
              { retryDelay: "8s" },
            ],
          },
        }),
        { status: 429, headers: { "Retry-After": "8" } },
      );
    }) as typeof fetch;

    const result = await describeImage("gemini-key", visionBody);
    await flushSignals();

    assert.equal(calls, 1);
    assert.deepEqual(result, { ok: false, error: COPY.findUnavailable });
    const quota = captured.find(
      (s) => s.kind === "metric" && s.name === "looktag.provider.quota_errors",
    );
    assert.equal(quota?.attributes.error_code, "RESOURCE_EXHAUSTED");
    assert.equal(quota?.attributes.quota_metric, "generate_requests_per_model");
    const log = captured.find((s) => s.kind === "log" && s.body === "provider_quota_error");
    assert.equal(log?.attributes.retry_after_s, 8);
  });

  it("does not call the network when the key is missing", async () => {
    let called = 0;
    globalThis.fetch = (async () => {
      called += 1;
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    const result = await describeImage("", visionBody);
    assert.deepEqual(result, { ok: false, error: COPY.findUnavailable });
    assert.equal(called, 0);
  });

  it("drops thought parts so thinking text cannot break the JSON", async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  { thought: true, text: "The coat sits near the middle. Not JSON." },
                  { text: '{"pieces":[{"name":"wool coat","brand":"","query":"wool coat","x":48,"y":36}]}' },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      )) as typeof fetch;

    const result = await describeImage("gemini-key", visionBody);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.text.includes("Not JSON"), false);
      assert.match(result.text, /"pieces"/);
    }
  });

  it("retries one transient 5xx and returns the pieces JSON", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      if (calls === 1) return new Response("unavailable", { status: 503 });
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  { thought: true, text: "planning" },
                  { text: '{"pieces":[]}' },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const result = await describeImage("gemini-key", visionBody);
    assert.equal(calls, 2);
    assert.deepEqual(result, { ok: true, text: '{"pieces":[]}', citations: [] });
  });

  it("returns a retryable error after a second 5xx instead of locking find", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response("unavailable", { status: 500 });
    }) as typeof fetch;

    const result = await describeImage("gemini-key", visionBody);
    assert.equal(calls, 2);
    assert.deepEqual(result, { ok: false, error: COPY.findRetry });
    assert.equal(isAiUnavailableMessage(COPY.findRetry), false);
    assert.notEqual(COPY.findRetry, COPY.findUnavailable);
  });
});

describe("gemini searchProducts", () => {
  it("wraps generateContent text as an SSE response the offer parser can read", async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: '{"offers":[{"url":"https://www.zalando.de/coat.html"}]}' }],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 9 },
        }),
        { status: 200 },
      )) as typeof fetch;

    const response = await searchProducts({
      apiKey: "gemini-key",
      model: "ignored",
      prompt: "buy coat",
      domains: ["zalando.de"],
    });
    assert.ok(response);
    const text = await response.text();
    assert.match(text, /zalando\.de\/coat\.html/);
    assert.match(text, /\[DONE\]/);
  });

  it("returns null on 429 and records RESOURCE_EXHAUSTED", async () => {
    const captured: TelemetrySignal[] = [];
    setTelemetrySink((signals) => {
      captured.push(...signals);
    });
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: { status: "RESOURCE_EXHAUSTED" } }), {
        status: 429,
      })) as typeof fetch;

    const outcome = await searchProductsWithMeta({
      apiKey: "gemini-key",
      model: "ignored",
      prompt: "buy coat",
      domains: ["zalando.de"],
    });
    await flushSignals();
    assert.equal(outcome.response, null);
    assert.equal(outcome.status, 429);
    const quota = captured.find(
      (s) => s.kind === "metric" && s.name === "looktag.provider.quota_errors",
    );
    assert.equal(quota?.attributes.operation, "search_products");
    assert.equal(quota?.attributes.error_code, "RESOURCE_EXHAUSTED");
  });
});

describe("AI_PROVIDER=gemini wiring", () => {
  it("selects gemini without changing unset xAI/stub defaults", async () => {
    assert.equal(resolveAiProvider({}), "stub");
    assert.equal(resolveAiProvider({ XAI_API_KEY: "x" }), "xai");
    assert.equal(resolveAiProvider({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "g" }), "gemini");
    assert.equal(aiAvailable({ AI_PROVIDER: "gemini", GOOGLE_API_KEY: "g" }), true);
    assert.equal(aiAvailable({ AI_PROVIDER: "gemini" }), false);
    assert.equal(readAiApiKey({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "g" }), "g");

    process.env.AI_PROVIDER = "gemini";
    process.env.GEMINI_API_KEY = "gemini-live";
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "ok" }] } }],
          usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 },
        }),
        { status: 200 },
      )) as typeof fetch;

    const vision = await resolveDescribe("gemini-live", visionBody);
    assert.equal(vision.ok, true);
    const search = await resolveSearch({
      apiKey: "gemini-live",
      model: "m",
      prompt: "p",
      domains: [],
    });
    assert.ok(search);
  });

  it("falls back to the stub when gemini is selected without a key", async () => {
    process.env.AI_PROVIDER = "gemini";
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    const vision = await resolveDescribe("", visionBody);
    assert.deepEqual(vision, { ok: false, error: COPY.findUnavailable });
    assert.equal(
      await resolveSearch({ apiKey: "", model: "m", prompt: "p", domains: [] }),
      null,
    );
  });
});
