import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { braveSearchUrl, buildBraveQuery } from "../providers/shop-search/brave.ts";
import type { TelemetrySignal } from "../observability/model.ts";
import { flushSignals, setTelemetrySink } from "../observability/runtime.ts";
import { pieceSearchQueries } from "./suggest-vision.ts";
import { flushShopTelemetry, recordSearchStage } from "./shop-telemetry.ts";
import {
  braveSearch,
  collectShopOffers,
  loadBraveSearchMode,
  regionalizeOffers,
  resolveBraveSearchMode,
  roundRobinOffers,
} from "./suggest-engines.ts";
import type { CatalogShop, SuggestedOffer, SuggestSearchConfig } from "./suggest-types.ts";

const originalFetch = globalThis.fetch;
const previousMode = process.env.BRAVE_SEARCH_MODE;

const shops: CatalogShop[] = [
  { id: "zalando", name: "Zalando", domains: ["zalando.de", "zalando.co.uk"] },
  { id: "zara", name: "Zara", domains: ["zara.com"] },
  { id: "cos", name: "COS", domains: ["cos.com"] },
  { id: "hm", name: "H&M", domains: ["hm.com"] },
];

function config(overrides: Partial<SuggestSearchConfig> = {}): SuggestSearchConfig {
  return {
    engine: "brave",
    country: "DE",
    braveApiKey: "brave-test-key",
    googleApiKey: "",
    googleCx: "",
    retailers: shops,
    ...overrides,
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function hits(urls: { url: string; title?: string }[]): Response {
  return json({ web: { results: urls } });
}

afterEach(async () => {
  globalThis.fetch = originalFetch;
  if (previousMode === undefined) delete process.env.BRAVE_SEARCH_MODE;
  else process.env.BRAVE_SEARCH_MODE = previousMode;
  await flushSignals();
  await flushShopTelemetry();
  setTelemetrySink(null);
});

describe("brave query params", () => {
  it("does not append the country name and sets locale, count, and web filters", () => {
    const de = new URL(braveSearchUrl("wool coat", { id: "DE", name: "Germany" }, ["zalando.de"]));
    assert.equal(de.searchParams.get("q"), "site:zalando.de wool coat");
    assert.equal(de.searchParams.get("q")?.includes("Germany"), false);
    assert.equal(de.searchParams.get("count"), "20");
    assert.equal(de.searchParams.get("country"), "de");
    assert.equal(de.searchParams.get("search_lang"), "de");
    assert.equal(de.searchParams.get("ui_lang"), "de-DE");
    assert.equal(de.searchParams.get("result_filter"), "web");
    assert.equal(de.searchParams.get("extra_snippets"), "1");

    const batched = new URL(
      braveSearchUrl("wool coat", { id: "DE", name: "Germany" }, ["zalando.de", "cos.com", "hm.com"]),
    );
    assert.equal(
      batched.searchParams.get("q"),
      "(site:zalando.de OR site:cos.com OR site:hm.com) wool coat",
    );
    assert.equal(buildBraveQuery("wool coat", []), "wool coat");

    const us = new URL(braveSearchUrl("wool coat", { id: "US", name: "United States" }, ["nordstrom.com"]));
    assert.equal(us.searchParams.get("search_lang"), "en");
    assert.equal(us.searchParams.get("ui_lang"), "en-US");
    assert.equal(us.searchParams.get("country"), "us");
    assert.equal(us.searchParams.get("q")?.includes("United States"), false);
  });
});

describe("piece query fallback", () => {
  it("searches the local query first outside English-speaking countries", () => {
    const item = { searchQuery: "COS brown wool coat", queryLocal: "COS brauner Wollmantel" };
    assert.deepEqual(pieceSearchQueries(item, "DE"), ["COS brauner Wollmantel", "COS brown wool coat"]);
    assert.deepEqual(pieceSearchQueries(item, "gb"), ["COS brown wool coat"]);
    assert.deepEqual(pieceSearchQueries({ searchQuery: "COS brown wool coat" }, "DE"), ["COS brown wool coat"]);
  });
});

describe("braveSearchMode resolution", () => {
  it("lets the env win over settings", () => {
    assert.equal(resolveBraveSearchMode({ BRAVE_SEARCH_MODE: "quota" }, "max-recall"), "quota");
    assert.equal(resolveBraveSearchMode({ BRAVE_SEARCH_MODE: "nope" }, "quota"), "quota");
    assert.equal(resolveBraveSearchMode({}, null), "max-recall");
  });

  it("skips the settings database during unit tests when nothing else is set", async () => {
    delete process.env.BRAVE_SEARCH_MODE;
    assert.equal(await loadBraveSearchMode({}), "max-recall");
    assert.equal(await loadBraveSearchMode({ braveSearchMode: "quota" }), "quota");
    process.env.BRAVE_SEARCH_MODE = "quota";
    assert.equal(await loadBraveSearchMode({ braveSearchMode: "max-recall" }), "quota");
  });
});

describe("max-recall and quota search", () => {
  it("fans out one query per shop and round-robins strict product pages", async () => {
    const urls: string[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      urls.push(url);
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 20));
      inFlight -= 1;
      const q = new URL(url).searchParams.get("q") ?? "";
      if (q.startsWith("site:zalando.de")) {
        return hits([
          { url: "https://www.zalando.de/weekday-coat-dark-brown-web21u048-o11.html", title: "Brown" },
          { url: "https://www.zalando.de/weekday-coat-navy-web21u049-o11.html", title: "Navy" },
          { url: "https://www.zalando.de/weekday-coat-black-web21u050-o11.html", title: "Black" },
        ]);
      }
      if (q.startsWith("site:zara.com")) {
        return hits([{ url: "https://www.zara.com/de/de/short-wool-coat-p04070023.html", title: "Zara coat" }]);
      }
      if (q.startsWith("site:cos.com")) {
        return hits([{ url: "https://www.cos.com/en-de/women/product/wool-coat-1298577004", title: "COS coat" }]);
      }
      return hits([{ url: "https://www2.hm.com/de_de/ladies/coats.html", title: "H&M coats" }]);
    }) as typeof fetch;

    delete process.env.BRAVE_SEARCH_MODE;
    const offers = await braveSearch("wool coat", config({ braveSearchMode: "max-recall" }), shops);
    assert.equal(urls.length, 4);
    assert.ok(maxInFlight >= 4);
    assert.ok(urls.every((url) => !new URL(url).searchParams.get("q")?.includes(" OR ")));
    assert.deepEqual(
      offers.map((offer) => offer.retailerId),
      ["zalando", "zara", "cos", "zalando"],
    );
    assert.match(offers[0]!.url, /web21u048/);
    assert.match(offers[3]!.url, /web21u049/);
    assert.equal(offers[1]!.price, "");
  });

  it("sends one parenthesized batch when BRAVE_SEARCH_MODE=quota", async () => {
    const urls: string[] = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      urls.push(String(input));
      return hits([
        { url: "https://www.zalando.de/weekday-coat-dark-brown-web21u048-o11.html", title: "Coat EUR 129" },
      ]);
    }) as typeof fetch;

    process.env.BRAVE_SEARCH_MODE = "quota";
    const picked = shops.filter((shop) => shop.id !== "zara");
    const offers = await braveSearch("wool coat", config({ braveSearchMode: "max-recall", retailers: picked }), picked);
    assert.equal(urls.length, 1);
    assert.equal(
      new URL(urls[0]!).searchParams.get("q"),
      "(site:zalando.de OR site:cos.com OR site:hm.com) wool coat",
    );
    assert.equal(new URL(urls[0]!).searchParams.get("count"), "20");
    assert.equal(offers.length, 1);
    assert.equal(offers[0]!.price, "129");
  });
});

describe("two-tier offers", () => {
  it("ranks product pages ahead of category links and drops the wrong region", () => {
    const collected = collectShopOffers({
      hits: [
        { url: "https://www.zalando.de/women/coats", title: "Coats" },
        { url: "https://www.zalando.de/weekday-coat-dark-brown-web21u048-o11.html", title: "Wool coat EUR 89" },
        { url: "https://www.zara.com/us/short-wool-coat-p099.html", title: "US coat" },
        { url: "https://evil.example/p/1", title: "Nope" },
      ],
      shops,
      country: "DE",
      domains: ["zalando.de", "zara.com", "cos.com"],
      query: "wool coat",
      allowSimilar: true,
    });
    assert.equal(collected.offers[0]?.retailerId, "zalando");
    assert.match(collected.offers[0]?.url ?? "", /web21u048/);
    assert.equal(collected.offers[0]?.price, "89");
    assert.equal(collected.offers.some((offer) => offer.url.includes("/women/coats")), true);
    assert.equal(collected.offers.find((offer) => offer.url.includes("/women/coats"))?.price, "");
    assert.deepEqual(
      collected.dropped.map((row) => row.reason).sort(),
      ["not_pdp", "region", "unknown_shop"].sort(),
    );
  });

  it("falls back to an unpriced shop link when nothing is a product page", () => {
    const collected = collectShopOffers({
      hits: [{ url: "https://www.zalando.de/", title: "Zalando" }, { url: "https://evil.example/coat", title: "x" }],
      shops,
      country: "DE",
      domains: ["zalando.de", "cos.com"],
      query: "wool coat",
      allowSimilar: true,
    });
    assert.equal(collected.offers.length, 2);
    assert.equal(collected.offers.every((offer) => offer.price === ""), true);
    assert.match(collected.offers[0]?.title ?? "", /^Shop similar at /);
    assert.match(collected.offers[0]?.url ?? "", /zalando\.de\/search\?q=wool%20coat/);
    const kept = regionalizeOffers(collected.offers, shops, "DE");
    assert.equal(kept.length, 2);
    assert.equal(kept.every((offer) => offer.price === ""), true);
  });

  it("round-robins groups instead of draining the first shop", () => {
    const zalando = (id: string): SuggestedOffer => ({
      url: `https://www.zalando.de/coat-${id}-web21u0${id}-o11.html`,
      title: id,
      price: "",
      currency: "EUR",
      retailerId: "zalando",
    });
    const merged = roundRobinOffers([
      [zalando("48"), zalando("49"), zalando("50")],
      [{ url: "https://www.zara.com/de/de/coat-p1.html", title: "z", price: "", currency: "EUR", retailerId: "zara" }],
    ]);
    assert.deepEqual(
      merged.map((offer) => offer.retailerId),
      ["zalando", "zara", "zalando", "zalando"],
    );
  });
});

describe("search filter telemetry", () => {
  it("records raw hits, drop reasons, mode, and a query on an empty search", async () => {
    const signals: TelemetrySignal[] = [];
    setTelemetrySink((batch) => {
      signals.push(...batch);
    });
    globalThis.fetch = (async () =>
      json(
        {
          web: {
            results: [
              { url: "https://evil.example/coat", title: "Nope" },
              { url: "https://www.zara.com/us/short-wool-coat-p099.html", title: "US" },
              { url: "https://www.zalando.de/", title: "Home" },
            ],
          },
        },
        200,
      )) as typeof fetch;

    delete process.env.BRAVE_SEARCH_MODE;
    const offers = await braveSearch("wool coat", config({ retailers: [shops[0]!] }), [shops[0]!]);
    await flushSignals();

    assert.equal(offers.length, 1);
    assert.equal(offers[0]?.price, "");
    assert.match(offers[0]?.title ?? "", /Shop similar at Zalando/);

    const metrics = signals.filter((signal) => signal.kind === "metric");
    assert.equal(metrics.some((metric) => metric.name === "looktag.search.raw_hits" && metric.value === 3), true);
    assert.equal(
      metrics.some((metric) => metric.name === "looktag.search.mode" && metric.attributes.mode === "max-recall"),
      true,
    );
    assert.equal(
      metrics.some(
        (metric) => metric.name === "looktag.search.dropped" && metric.attributes.reason === "unknown_shop",
      ),
      true,
    );
    assert.equal(
      metrics.some((metric) => metric.name === "looktag.search.dropped" && metric.attributes.reason === "region"),
      true,
    );
    assert.equal(
      metrics.some((metric) => metric.name === "looktag.search.dropped" && metric.attributes.reason === "not_pdp"),
      true,
    );
    const probes = signals.filter((signal) => signal.kind === "log" && signal.body === "shop_probe_result");
    assert.equal(probes.some((log) => JSON.stringify(log.attributes).includes("wool coat")), false);
    assert.equal(signals.some((signal) => signal.kind === "log" && signal.body === "shop_search_empty"), false);
  });

  it("warns with the query and dropped URLs when Brave returns nothing usable", async () => {
    const signals: TelemetrySignal[] = [];
    setTelemetrySink((batch) => {
      signals.push(...batch);
    });
    globalThis.fetch = (async () => new Response("nope", { status: 500 })) as typeof fetch;
    const offers = await braveSearch("brown wool coat", config({ retailers: [shops[0]!] }), [shops[0]!]);
    await flushSignals();
    assert.deepEqual(offers, []);
    const empty = signals.find((signal) => signal.kind === "log" && signal.body === "shop_search_empty");
    assert.equal(empty?.kind, "log");
    if (empty?.kind !== "log") return;
    assert.equal(empty.severity, "WARN");
    assert.equal(empty.attributes.query, "brown wool coat");
    assert.equal(empty.attributes.mode, "max-recall");
    assert.equal(JSON.stringify(signals).includes("brave-test-key"), false);
  });

  it("logs up to three dropped URLs when a search keeps zero offers", async () => {
    const signals: TelemetrySignal[] = [];
    setTelemetrySink((batch) => {
      signals.push(...batch);
    });
    recordSearchStage({
      mode: "quota",
      rawHits: 4,
      offerCount: 0,
      query: "brown wool coat",
      dropped: [
        { url: "https://evil.example/a", reason: "unknown_shop" },
        { url: "https://www.zara.com/us/coat", reason: "region" },
        { url: "https://www.zalando.de/", reason: "not_pdp" },
        { url: "https://www.zalando.de/extra", reason: "not_pdp" },
      ],
    });
    await flushSignals();
    const empty = signals.find((signal) => signal.kind === "log" && signal.body === "shop_search_empty");
    assert.equal(empty?.kind, "log");
    if (empty?.kind !== "log") return;
    assert.equal(empty.attributes.dropped_url_1, "https://evil.example/a");
    assert.equal(empty.attributes.dropped_reason_2, "region");
    assert.equal(empty.attributes.dropped_url_3, "https://www.zalando.de/");
    assert.equal(empty.attributes.dropped_url_4, undefined);
    assert.equal(
      signals.filter((signal) => signal.kind === "metric" && signal.name === "looktag.search.dropped").length,
      3,
    );
  });
});
