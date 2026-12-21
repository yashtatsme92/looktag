import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CANARY_SHOPS,
  createOtlpCanarySink,
  parseCanaryArgs,
  runCanary,
  selectCanaryEngine,
} from "../../../scripts/shop-canary.mjs";
import { isValidShopHostname, normalizeRetailerDomain } from "./shop-telemetry.ts";

describe("scripts/shop-canary.mjs", () => {
  it("contains the exact canonical 20-shop DE (10) + IN (10) canary list", () => {
    assert.equal(CANARY_SHOPS.length, 20);
    const de = CANARY_SHOPS.filter((s) => s.region === "DE");
    const india = CANARY_SHOPS.filter((s) => s.region === "IN");
    assert.equal(de.length, 10);
    assert.equal(india.length, 10);

    assert.deepEqual(
      de.map((s) => s.domain),
      [
        "zalando.de",
        "zara.com",
        "cos.com",
        "hm.com",
        "uniqlo.com",
        "arket.com",
        "stories.com",
        "massimodutti.com",
        "mango.com",
        "aboutyou.de",
      ],
    );
    assert.deepEqual(
      india.map((s) => s.domain),
      [
        "myntra.com",
        "ajio.com",
        "nykaafashion.com",
        "fabindia.com",
        "biba.in",
        "tatacliq.com",
        "westside.com",
        "perniaspopupshop.com",
        "jaypore.com",
        "rubans.in",
      ],
    );

    for (const shop of CANARY_SHOPS) {
      assert.equal(isValidShopHostname(shop.domain), true, shop.domain);
      assert.equal(normalizeRetailerDomain(shop.domain), shop.domain);
      assert.ok(shop.query.trim().length > 0, shop.domain);
    }
  });

  it("selects canary engine from env cleanly", () => {
    assert.equal(selectCanaryEngine({}), "duckduckgo");
    assert.equal(selectCanaryEngine({ BRAVE_API_KEY: "b" }), "brave");
    assert.equal(selectCanaryEngine({ XAI_API_KEY: "x", BRAVE_API_KEY: "b" }), "xai");
    assert.equal(selectCanaryEngine({ GOOGLE_API_KEY: "g", GOOGLE_CX: "cx" }), "google");
    assert.equal(selectCanaryEngine({ XAI_API_KEY: "x", SHOP_CANARY_ENGINE: "duckduckgo" }), "duckduckgo");
  });

  it("parses CLI flags and runs canary through searchFn with trigger: canary", async () => {
    assert.deepEqual(parseCanaryArgs(["--region=IN", "--limit=3", "--dry-run"]), {
      region: "IN",
      limit: 3,
      dryRun: true,
    });

    const calls: Array<{ query: string; country: string; domain: string; trigger?: string }> = [];
    const summary = await runCanary({
      env: {},
      shops: CANARY_SHOPS.slice(0, 2),
      searchFn: async (_key, query, config, shops, options) => {
        calls.push({
          query,
          country: config.country,
          domain: shops[0]!.domains[0]!,
          trigger: options?.trigger,
        });
        return [];
      },
    });

    assert.equal(summary.total, 2);
    assert.equal(summary.engine, "duckduckgo");
    assert.equal(calls.length, 2);
    assert.equal(calls[0]!.domain, "zalando.de");
    assert.equal(calls[0]!.trigger, "canary");
    assert.equal(calls[1]!.domain, "zara.com");
    assert.equal(calls[1]!.trigger, "canary");
  });

  it("creates an OTLP-only sink that posts metrics and logs without Postgres", async () => {
    const posted: Array<{ url: string; headers: Record<string, string> }> = [];
    const sink = createOtlpCanarySink(
      {
        OTEL_EXPORTER_OTLP_ENDPOINT: "https://otlp.example.com/otlp",
        OTEL_EXPORTER_OTLP_HEADERS: "Authorization=Basic abc123",
        OTEL_SERVICE_NAME: "looktag-canary",
      },
      {
        post: async (url, headers) => {
          posted.push({ url, headers });
          return new Response("{}", { status: 200 });
        },
      },
    );

    await sink([
      {
        kind: "metric",
        id: "m1",
        name: "looktag.shop.search_requests",
        type: "counter",
        value: 1,
        timeUnixNano: "1700000000000000000",
        attributes: { retailer_domain: "zalando.de", trigger: "canary" },
      },
      {
        kind: "log",
        id: "l1",
        severity: "INFO",
        body: "shop_probe_result",
        timeUnixNano: "1700000000000000000",
        attributes: { retailer_domain: "zalando.de", trigger: "canary" },
      },
    ]);

    assert.equal(posted.length, 2);
    assert.equal(posted[0]!.url, "https://otlp.example.com/otlp/v1/metrics");
    assert.equal(posted[0]!.headers.Authorization, "Basic abc123");
    assert.equal(posted[1]!.url, "https://otlp.example.com/otlp/v1/logs");
  });
});
