import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { TelemetrySignal } from "../observability/model.ts";
import { flushSignals, setTelemetrySink } from "../observability/runtime.ts";
import { fetchProductImage } from "./product-image.ts";
import { flushShopTelemetry } from "./shop-telemetry.ts";
import { braveSearch, duckDuckGoSearch, resolveBraveApiKey, withServerSearchConfig } from "./suggest-engines.ts";
import { searchOffers } from "./suggest-search.ts";
import type { CatalogShop, SuggestSearchConfig } from "./suggest-types.ts";

const originalFetch = globalThis.fetch;

const zalandoShop: CatalogShop = {
  id: "zalando",
  name: "Zalando",
  domains: ["zalando.de"],
};

const myntraShop: CatalogShop = {
  id: "myntra.com",
  name: "myntra.com",
  domains: ["myntra.com"],
};

function makeConfig(overrides: Partial<SuggestSearchConfig> = {}): SuggestSearchConfig {
  return {
    engine: "brave",
    country: "DE",
    braveApiKey: "brave-test-key",
    googleApiKey: "",
    googleCx: "",
    retailers: [zalandoShop],
    ...overrides,
  };
}

afterEach(async () => {
  globalThis.fetch = originalFetch;
  await flushSignals();
  await flushShopTelemetry();
  setTelemetrySink(null);
});

describe("fetchProductImage telemetry", () => {
  it("records 200 resolved link_parse probe when og:image is extracted", async () => {
    const signals: TelemetrySignal[] = [];
    setTelemetrySink((batch) => { signals.push(...batch); });

    globalThis.fetch = (async () =>
      new Response(
        '<html><head><meta property="og:image" content="https://img.zalando.net/coat.jpg"></head></html>',
        { status: 200, headers: { "content-type": "text/html" } },
      )) as typeof fetch;

    const img = await fetchProductImage("https://www.zalando.de/wool-coat-123.html", {
      region: "DE",
      trigger: "user",
      lookup: async () => ["93.184.216.34"],
    });
    await flushSignals();

    assert.equal(img, "https://img.zalando.net/coat.jpg");
    const log = signals.find((s) => s.kind === "log");
    assert.equal(log?.severity, "INFO");
    assert.equal(log?.attributes.retailer_domain, "zalando.de");
    assert.equal(log?.attributes.provider, "direct");
    assert.equal(log?.attributes.status_code, "200");
    assert.equal(log?.attributes.resolved_product_page, true);
    assert.equal(log?.attributes.operation, "link_parse");
    assert.equal(log?.attributes.trigger, "user");
  });

  for (const [status, expectedBucket, expectedError] of [
    [403, "403", "blocked"],
    [429, "429", "rate_limited"],
    [500, "5xx", "server_error"],
  ] as const) {
    it(`records HTTP ${status} (${expectedBucket} / ${expectedError}) and returns undefined`, async () => {
      const signals: TelemetrySignal[] = [];
      setTelemetrySink((batch) => { signals.push(...batch); });

      globalThis.fetch = (async () => new Response("blocked", { status })) as typeof fetch;

      const img = await fetchProductImage("https://www.zara.com/de/en/blazer-p123.html", {
        region: "DE",
        trigger: "canary",
        lookup: async () => ["93.184.216.34"],
      });
      await flushSignals();

      assert.equal(img, undefined);
      const log = signals.find((s) => s.kind === "log");
      assert.equal(log?.severity, "WARN");
      assert.equal(log?.attributes.retailer_domain, "zara.com");
      assert.equal(log?.attributes.status_code, expectedBucket);
      assert.equal(log?.attributes.error_type, expectedError);
      assert.equal(log?.attributes.resolved_product_page, false);
      assert.equal(log?.attributes.trigger, "canary");
    });
  }

  it("records timeout errors on AbortError / TimeoutError", async () => {
    const signals: TelemetrySignal[] = [];
    setTelemetrySink((batch) => { signals.push(...batch); });

    globalThis.fetch = (async () => {
      const err = new Error("The operation timed out");
      err.name = "TimeoutError";
      throw err;
    }) as typeof fetch;

    const img = await fetchProductImage("https://www.myntra.com/kurtas/item-123/buy", {
      region: "IN",
      trigger: "canary",
      lookup: async () => ["93.184.216.34"],
    });
    await flushSignals();

    assert.equal(img, undefined);
    const log = signals.find((s) => s.kind === "log");
    assert.equal(log?.severity, "WARN");
    assert.equal(log?.attributes.retailer_domain, "myntra.com");
    assert.equal(log?.attributes.region, "IN");
    assert.equal(log?.attributes.status_code, "timeout");
    assert.equal(log?.attributes.error_type, "timeout");
  });
});

describe("suggest-search & suggest-engines telemetry", () => {
  it("records Brave 429 and preserves fallback to DuckDuckGo + link_parse enrichment", async () => {
    const signals: TelemetrySignal[] = [];
    setTelemetrySink((batch) => { signals.push(...batch); });

    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/res/v1/web/search")) {
        return new Response("rate limited", { status: 429 });
      }
      if (url.includes("/html/?q=")) {
        const target = encodeURIComponent("https://www.zalando.de/wool-trench-coat-ma121u0-a11.html");
        return new Response(`<a class="result__a" href="https://search.example/l/?uddg=${target}">Coat</a>`, {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (url.includes("zalando.de")) {
        return new Response(
          '<meta property="og:image" content="https://img.zalando.net/trench.jpg">',
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    const offers = await searchOffers("", "wool trench coat", makeConfig(), [zalandoShop], {
      trigger: "user",
      lookup: async () => ["93.184.216.34"],
    });
    await flushSignals();

    assert.equal(offers.length, 1);
    assert.equal(offers[0]!.imageUrl, "https://img.zalando.net/trench.jpg");

    const logs = signals.filter((s) => s.kind === "log");
    assert.equal(logs.length, 5);

    const quotaLog = logs.find((l) => l.body === "provider_quota_error");
    assert.equal(quotaLog?.severity, "WARN");
    assert.equal(quotaLog?.attributes.provider, "brave");
    assert.equal(quotaLog?.attributes.status_code, "429");
    assert.equal(quotaLog?.attributes.error_code, "RATE_LIMITED");

    const braveLog = logs.find((l) => l.attributes.provider === "brave" && l.body === "shop_probe_result");
    assert.equal(braveLog?.severity, "WARN");
    assert.equal(braveLog?.attributes.status_code, "429");
    assert.equal(braveLog?.attributes.error_type, "rate_limited");
    assert.equal(braveLog?.attributes.retailer_domain, "zalando.de");
    assert.equal(braveLog?.attributes.operation, "search");

    const ddgLog = logs.find((l) => l.attributes.provider === "duckduckgo");
    assert.equal(ddgLog?.severity, "INFO");
    assert.equal(ddgLog?.attributes.status_code, "200");
    assert.equal(ddgLog?.attributes.resolved_product_page, true);
    assert.equal(ddgLog?.attributes.retailer_domain, "zalando.de");

    const imgLog = logs.find((l) => l.attributes.provider === "direct");
    assert.equal(imgLog?.severity, "INFO");
    assert.equal(imgLog?.attributes.operation, "link_parse");
    assert.equal(imgLog?.attributes.retailer_domain, "zalando.de");
  });

  it("records Brave 500 and DuckDuckGo 403 & timeout cleanly for IN canary shops", async () => {
    const signals: TelemetrySignal[] = [];
    setTelemetrySink((batch) => { signals.push(...batch); });

    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/res/v1/web/search")) {
        return new Response("internal error", { status: 500 });
      }
      if (url.includes("/html/?q=")) {
        return new Response("forbidden", { status: 403 });
      }
      return new Response("", { status: 404 });
    }) as typeof fetch;

    const offers = await braveSearch(
      "cotton kurta set women",
      makeConfig({ country: "IN", retailers: [myntraShop] }),
      [myntraShop],
      { trigger: "canary" },
    );
    assert.deepEqual(offers, []);

    const ddgOffers = await duckDuckGoSearch(
      "cotton kurta set women",
      makeConfig({ engine: "duckduckgo", country: "IN", retailers: [myntraShop] }),
      [myntraShop],
      { trigger: "canary" },
    );
    assert.deepEqual(ddgOffers, []);

    // Timeout on DuckDuckGo
    globalThis.fetch = (async () => {
      const err = new Error("timed out");
      err.name = "TimeoutError";
      throw err;
    }) as typeof fetch;
    await duckDuckGoSearch(
      "cotton kurta set women",
      makeConfig({ engine: "duckduckgo", country: "IN", retailers: [myntraShop] }),
      [myntraShop],
      { trigger: "canary" },
    );

    await flushSignals();
    const logs = signals.filter((s) => s.kind === "log");
    assert.equal(logs.length, 4);

    assert.equal(logs[0]!.attributes.status_code, "5xx");
    assert.equal(logs[0]!.attributes.region, "IN");
    assert.equal(logs[0]!.attributes.retailer_domain, "myntra.com");
    assert.equal(logs[0]!.attributes.trigger, "canary");
    assert.equal(logs[1]!.body, "shop_search_empty");
    assert.equal(logs[1]!.attributes.mode, "max-recall");
    assert.equal(JSON.stringify(logs[0]!.attributes).includes("kurta"), false);

    assert.equal(logs[2]!.attributes.status_code, "403");
    assert.equal(logs[2]!.attributes.error_type, "blocked");
    assert.equal(logs[2]!.attributes.region, "IN");

    assert.equal(logs[3]!.attributes.status_code, "timeout");
    assert.equal(logs[3]!.attributes.error_type, "timeout");
  });
});

describe("BRAVE_API_KEY server fallback", () => {
  const previous = process.env.BRAVE_API_KEY;

  afterEach(() => {
    if (previous === undefined) delete process.env.BRAVE_API_KEY;
    else process.env.BRAVE_API_KEY = previous;
  });

  it("uses the client key before the server env", () => {
    process.env.BRAVE_API_KEY = "server-key";
    assert.equal(resolveBraveApiKey(" client-key "), "client-key");
    assert.equal(resolveBraveApiKey("   "), "server-key");
    assert.equal(resolveBraveApiKey("", {}), "");
    const filled = withServerSearchConfig(makeConfig({ braveApiKey: "" }), { BRAVE_API_KEY: "server-key" });
    assert.equal(filled.braveApiKey, "server-key");
    assert.equal(withServerSearchConfig(makeConfig({ braveApiKey: "local" })).braveApiKey, "local");
  });

  it("searches with process.env.BRAVE_API_KEY when the client key is empty", async () => {
    process.env.BRAVE_API_KEY = "server-brave-key";
    let token = "";
    globalThis.fetch = (async (_input, init) => {
      token = String((init?.headers as Record<string, string> | undefined)?.["X-Subscription-Token"] ?? "");
      return new Response(
        JSON.stringify({
          web: {
            results: [
              {
                url: "https://www.zalando.de/mango-wool-coat-abcde1-c11.html",
                title: "Wool coat",
                description: "wool",
              },
            ],
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as typeof fetch;

    const offers = await braveSearch("wool coat", makeConfig({ braveApiKey: "" }), [zalandoShop]);
    assert.equal(token, "server-brave-key");
    assert.equal(offers.length, 1);
    assert.match(offers[0]?.url ?? "", /zalando\.de\/mango-wool-coat/);
  });
});
