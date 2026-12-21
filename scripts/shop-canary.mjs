#!/usr/bin/env node
/**
 * Weekly shop-blocking canary: runs 1 evergreen query per priority shop
 * (10 DE + 10 IN) through Looktag's real search + product-image fetch path
 * with `trigger: "canary"`, then flushes OTLP signals and PostHog captures.
 *
 * Usage:
 *   npm run canary:shops
 *   node --experimental-strip-types scripts/shop-canary.mjs [--region=DE|IN] [--limit=N] [--dry-run]
 */

import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { searchOffers } from "../src/lib/ai/suggest-search.ts";
import { flushShopTelemetry } from "../src/lib/ai/shop-telemetry.ts";
import {
  DEFAULT_CONFIG,
  configFromEnv,
  parseOtlpHeaders,
  resolveOtlpUrls,
} from "../src/lib/observability/model.ts";
import { encodeOtlpLogs, encodeOtlpMetrics } from "../src/lib/observability/otlp.ts";
import { flushSignals, setTelemetrySink } from "../src/lib/observability/runtime.ts";
import { postOtlp, resolveTelemetryProvider } from "../src/lib/providers/telemetry/index.ts";

/**
 * Canonical 20-shop DE + IN canary list & evergreen queries.
 * Keep this array easy to edit as priority shops evolve.
 * @type {ReadonlyArray<{ region: "DE" | "IN"; domain: string; query: string }>}
 */
export const CANARY_SHOPS = Object.freeze([
  // DE (10)
  { region: "DE", domain: "zalando.de", query: "wool trench coat women" },
  { region: "DE", domain: "zara.com", query: "black tailored blazer women" },
  { region: "DE", domain: "cos.com", query: "merino wool sweater" },
  { region: "DE", domain: "hm.com", query: "oversized white cotton shirt" },
  { region: "DE", domain: "uniqlo.com", query: "cashmere crew neck sweater" },
  { region: "DE", domain: "arket.com", query: "ribbed wool beanie" },
  { region: "DE", domain: "stories.com", query: "leather ankle boots" },
  { region: "DE", domain: "massimodutti.com", query: "linen tailored trousers" },
  { region: "DE", domain: "mango.com", query: "black leather crossbody bag" },
  { region: "DE", domain: "aboutyou.de", query: "straight leg blue jeans" },
  // IN (10)
  { region: "IN", domain: "myntra.com", query: "cotton kurta set women" },
  { region: "IN", domain: "ajio.com", query: "oversized denim jacket" },
  { region: "IN", domain: "nykaafashion.com", query: "embroidered silk kurta" },
  { region: "IN", domain: "fabindia.com", query: "cotton straight kurta" },
  { region: "IN", domain: "biba.in", query: "printed anarkali suit" },
  { region: "IN", domain: "tatacliq.com", query: "leather tote bag women" },
  { region: "IN", domain: "westside.com", query: "linen midi dress" },
  { region: "IN", domain: "perniaspopupshop.com", query: "chanderi kurta set" },
  { region: "IN", domain: "jaypore.com", query: "handloom cotton saree" },
  { region: "IN", domain: "rubans.in", query: "gold plated jhumka earrings" },
]);

/**
 * Pick the search engine for canary runs from environment variables.
 * @param {Record<string, string | undefined>} env
 * @returns {"xai" | "brave" | "google" | "duckduckgo"}
 */
export function selectCanaryEngine(env = process.env) {
  const explicit = (env.SHOP_CANARY_ENGINE || "").trim().toLowerCase();
  if (explicit === "xai" || explicit === "brave" || explicit === "google" || explicit === "duckduckgo") {
    return explicit;
  }
  if ((env.XAI_API_KEY || "").trim()) return "xai";
  if ((env.BRAVE_API_KEY || "").trim()) return "brave";
  if ((env.GOOGLE_API_KEY || "").trim() && (env.GOOGLE_CX || "").trim()) return "google";
  return "duckduckgo";
}

/**
 * Build a standalone OTLP-only sink (no Postgres required) for CLI/CI canary runs.
 * @param {Record<string, string | undefined>} env
 * @param {{ post?: typeof postOtlp }} [deps]
 */
export function createOtlpCanarySink(env = process.env, deps = {}) {
  const cfg = configFromEnv(env);
  if (cfg.enabled === false || resolveTelemetryProvider(env) === "none") {
    return async () => {};
  }
  const urls = resolveOtlpUrls(cfg.otlpEndpoint || "");
  if (!urls) {
    return async () => {};
  }
  const serviceName = cfg.serviceName || DEFAULT_CONFIG.serviceName;
  const headers = {
    "content-type": "application/json",
    ...parseOtlpHeaders(cfg.otlpHeaders || ""),
  };
  const post = deps.post ?? postOtlp;

  /** @param {import("../src/lib/observability/model.ts").TelemetrySignal[]} signals */
  return async (signals) => {
    const metrics = signals.filter((s) => s.kind === "metric");
    const logs = signals.filter((s) => s.kind === "log");
    const posts = [];
    if (metrics.length > 0) {
      posts.push(
        post(urls.metrics, headers, encodeOtlpMetrics(/** @type {any} */ (metrics), serviceName)).catch(
          () => undefined,
        ),
      );
    }
    if (logs.length > 0) {
      posts.push(
        post(urls.logs, headers, encodeOtlpLogs(/** @type {any} */ (logs), serviceName)).catch(
          () => undefined,
        ),
      );
    }
    if (posts.length > 0) await Promise.all(posts);
  };
}

/**
 * Parse optional CLI flags: --region=DE|IN, --limit=N, --dry-run
 * @param {string[]} argv
 */
export function parseCanaryArgs(argv = process.argv.slice(2)) {
  /** @type {{ region?: "DE" | "IN"; limit?: number; dryRun: boolean }} */
  const opts = { dryRun: false };
  for (const arg of argv) {
    if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg.startsWith("--region=")) {
      const val = arg.slice("--region=".length).trim().toUpperCase();
      if (val === "DE" || val === "IN") opts.region = val;
    } else if (arg.startsWith("--limit=")) {
      const n = Number(arg.slice("--limit=".length));
      if (Number.isInteger(n) && n > 0) opts.limit = n;
    }
  }
  return opts;
}

/**
 * Run the canary suite across the selected shops.
 * @param {{
 *   env?: Record<string, string | undefined>;
 *   shops?: ReadonlyArray<{ region: "DE" | "IN"; domain: string; query: string }>;
 *   dryRun?: boolean;
 *   searchFn?: typeof searchOffers;
 * }} [options]
 */
export async function runCanary(options = {}) {
  const env = options.env ?? process.env;
  const shops = options.shops ?? CANARY_SHOPS;
  const dryRun = Boolean(options.dryRun);
  const engine = selectCanaryEngine(env);
  const apiKey = (env.XAI_API_KEY || "").trim();
  const braveApiKey = (env.BRAVE_API_KEY || "").trim();
  const googleApiKey = (env.GOOGLE_API_KEY || "").trim();
  const googleCx = (env.GOOGLE_CX || "").trim();
  const doSearch = options.searchFn ?? searchOffers;

  setTelemetrySink(createOtlpCanarySink(env));

  const results = [];
  for (const shop of shops) {
    const startMs = Date.now();
    if (dryRun) {
      results.push({
        region: shop.region,
        retailer_domain: shop.domain,
        engine,
        offers: 0,
        withImage: 0,
        durationMs: 0,
        dryRun: true,
      });
      continue;
    }

    const catalogShop = {
      id: shop.domain,
      name: shop.domain,
      domains: [shop.domain],
    };
    const config = {
      engine,
      country: shop.region,
      braveApiKey,
      googleApiKey,
      googleCx,
      retailers: [catalogShop],
    };
    try {
      const offers = await doSearch(apiKey, shop.query, config, [catalogShop], {
        trigger: "canary",
      });
      results.push({
        region: shop.region,
        retailer_domain: shop.domain,
        engine,
        offers: offers.length,
        withImage: offers.filter((o) => Boolean(o.imageUrl)).length,
        durationMs: Date.now() - startMs,
      });
    } catch {
      results.push({
        region: shop.region,
        retailer_domain: shop.domain,
        engine,
        offers: 0,
        withImage: 0,
        durationMs: Date.now() - startMs,
        error: true,
      });
    }
  }

  await flushSignals();
  await flushShopTelemetry();
  return { engine, total: results.length, resolved: results.filter((r) => r.offers > 0).length, results };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseCanaryArgs();
  let shops = [...CANARY_SHOPS];
  if (args.region) shops = shops.filter((s) => s.region === args.region);
  if (args.limit) shops = shops.slice(0, args.limit);

  const summary = await runCanary({ shops, dryRun: args.dryRun });
  console.log(
    JSON.stringify(
      {
        canary: "shop-blocking",
        engine: summary.engine,
        total: summary.total,
        resolved: summary.resolved,
        results: summary.results,
      },
      null,
      2,
    ),
  );
}
