import { detectRetailer, isProductUrl, pickSearchDomains, type Retailer } from "../looks/retailers.ts";
import {
  localizeProductUrl,
  resolveRegion,
  shopServesRegion,
  urlMatchesRegion,
} from "../looks/region.ts";
import type { CatalogShop, SuggestedOffer, SuggestSearchConfig } from "./suggest-types.ts";
import { searchEngineWithMeta } from "../providers/shop-search/index.ts";
import {
  normalizeRetailerDomain,
  recordShopProbe,
  type ShopTrigger,
} from "./shop-telemetry.ts";

const MAX_OFFERS = 4;

export type SearchProbeOptions = {
  trigger?: ShopTrigger;
};

type SearchRegionInfo = {
  id: string;
  name: string;
  currency: string;
  language: string;
};

/**
 * Resolve search region, supporting `IN` (India) for canary & future IN shops
 * even before `IN` is added to `packages/shared/src/region.ts`.
 */
export function resolveSearchRegion(country: string | undefined): SearchRegionInfo {
  const code = (country ?? "DE").trim().toUpperCase();
  if (code === "IN") {
    return { id: "IN", name: "India", currency: "INR", language: "en" };
  }
  return resolveRegion(code);
}

/**
 * Record search-stage shop probes:
 * - For single-domain searches (e.g. canary or 1-shop config), record 1 probe for that `retailer_domain`.
 * - For multi-domain searches, if offers resolved, record 1 probe per returned `retailer_domain`;
 *   if 0 offers resolved, record 1 aggregate probe with `retailer_domain: "unknown"` so we capture
 *   HTTP errors/429s/timeouts without falsely blaming a single uninvolved shop.
 */
export function recordSearchProbes(input: {
  provider: string;
  region: string;
  domains: string[];
  offers: SuggestedOffer[];
  status?: number;
  timedOut?: boolean;
  error?: unknown;
  durationMs: number;
  trigger?: ShopTrigger;
}): void {
  const trigger: ShopTrigger = input.trigger ?? "user";
  if (input.domains.length === 1) {
    recordShopProbe({
      retailerDomain: input.domains[0]!,
      provider: input.provider,
      region: input.region,
      status: input.status,
      timedOut: input.timedOut,
      error: input.error,
      resolvedProductPage: input.offers.length > 0,
      trigger,
      operation: "search",
      resultCount: input.offers.length,
      durationMs: input.durationMs,
    });
    return;
  }

  if (input.offers.length > 0) {
    const countsByDomain = new Map<string, number>();
    for (const offer of input.offers) {
      const domain = normalizeRetailerDomain(offer.url) ?? "unknown";
      countsByDomain.set(domain, (countsByDomain.get(domain) ?? 0) + 1);
    }
    for (const [domain, count] of countsByDomain) {
      recordShopProbe({
        retailerDomain: domain,
        provider: input.provider,
        region: input.region,
        status: input.status,
        timedOut: input.timedOut,
        error: input.error,
        resolvedProductPage: true,
        trigger,
        operation: "search",
        resultCount: count,
        durationMs: input.durationMs,
      });
    }
    return;
  }

  recordShopProbe({
    retailerDomain: "unknown",
    provider: input.provider,
    region: input.region,
    status: input.status,
    timedOut: input.timedOut,
    error: input.error,
    resolvedProductPage: false,
    trigger,
    operation: "search",
    resultCount: 0,
    durationMs: input.durationMs,
  });
}

export async function duckDuckGoSearch(
  query: string,
  config: SuggestSearchConfig,
  shops: CatalogShop[],
  options?: SearchProbeOptions,
): Promise<SuggestedOffer[]> {
  const region = resolveSearchRegion(config.country);
  const domains = pickSearchDomains(shops, region.id, 8);
  if (domains.length === 0) return [];
  const startMs = Date.now();
  const outcome = await searchEngineWithMeta(
    "duckduckgo",
    query,
    { id: region.id, name: region.name },
    domains,
  );
  const offers = uniqueOffers(
    outcome.hits.map((hit) => hit.url),
    shops,
    region.id,
  );
  recordSearchProbes({
    provider: "duckduckgo",
    region: region.id,
    domains,
    offers,
    status: outcome.status,
    timedOut: outcome.timedOut,
    error: outcome.error,
    durationMs: Date.now() - startMs,
    trigger: options?.trigger,
  });
  return offers;
}

export function resolveBraveApiKey(
  braveApiKey: string | undefined,
  env: { BRAVE_API_KEY?: string } = process.env,
): string {
  const fromClient = braveApiKey?.trim() ?? "";
  if (fromClient) return fromClient;
  return env.BRAVE_API_KEY?.trim() ?? "";
}

export function withServerSearchConfig<T extends { braveApiKey: string }>(
  config: T,
  env: { BRAVE_API_KEY?: string } = process.env,
): T {
  const braveApiKey = resolveBraveApiKey(config.braveApiKey, env);
  if (braveApiKey === config.braveApiKey) return config;
  return { ...config, braveApiKey };
}

export async function braveSearch(
  query: string,
  config: SuggestSearchConfig,
  shops: CatalogShop[],
  options?: SearchProbeOptions,
): Promise<SuggestedOffer[]> {
  const key = resolveBraveApiKey(config.braveApiKey);
  if (!key) return [];
  const region = resolveSearchRegion(config.country);
  const domains = pickSearchDomains(shops, region.id, 8);
  if (domains.length === 0) return [];
  const startMs = Date.now();
  const outcome = await searchEngineWithMeta(
    "brave",
    query,
    { id: region.id, name: region.name },
    domains,
    { braveApiKey: key },
    { trigger: options?.trigger },
  );
  const offers: SuggestedOffer[] = [];
  for (const row of outcome.hits) {
    const offer = urlToOffer(
      row.url,
      shops,
      {
        title: row.title,
        snippet: row.snippet,
        imageUrl: row.imageUrl,
      },
      config.country,
    );
    if (offer) offers.push(offer);
  }
  const sliced = offers.slice(0, MAX_OFFERS);
  recordSearchProbes({
    provider: "brave",
    region: region.id,
    domains,
    offers: sliced,
    status: outcome.status,
    timedOut: outcome.timedOut,
    error: outcome.error,
    durationMs: Date.now() - startMs,
    trigger: options?.trigger,
  });
  return sliced;
}

export async function googleSearch(
  query: string,
  config: SuggestSearchConfig,
  shops: CatalogShop[],
  options?: SearchProbeOptions,
): Promise<SuggestedOffer[]> {
  const key = config.googleApiKey.trim();
  const cx = config.googleCx.trim();
  if (!key || !cx) return [];
  const region = resolveSearchRegion(config.country);
  const domains = pickSearchDomains(shops, region.id, 8);
  if (domains.length === 0) return [];
  const startMs = Date.now();
  const outcome = await searchEngineWithMeta(
    "google",
    query,
    { id: region.id, name: region.name },
    domains,
    { googleApiKey: key, googleCx: cx },
  );
  const offers: SuggestedOffer[] = [];
  for (const row of outcome.hits) {
    const offer = urlToOffer(
      row.url,
      shops,
      {
        title: row.title,
        snippet: row.snippet,
        imageUrl: row.imageUrl,
      },
      config.country,
    );
    if (offer) offers.push(offer);
  }
  const sliced = offers.slice(0, MAX_OFFERS);
  recordSearchProbes({
    provider: "google",
    region: region.id,
    domains,
    offers: sliced,
    status: outcome.status,
    timedOut: outcome.timedOut,
    error: outcome.error,
    durationMs: Date.now() - startMs,
    trigger: options?.trigger,
  });
  return sliced;
}

export function uniqueOffers(urls: string[], shops: CatalogShop[], country: string): SuggestedOffer[] {
  const offers: SuggestedOffer[] = [];
  const seen = new Set<string>();
  const take = (preferNewRetailer: boolean) => {
    for (const url of urls) {
      if (offers.length >= MAX_OFFERS) return;
      const offer = urlToOffer(url, shops, undefined, country);
      if (!offer || seen.has(offer.url)) continue;
      if (preferNewRetailer && offers.some((row) => row.retailerId === offer.retailerId)) continue;
      seen.add(offer.url);
      offers.push(offer);
    }
  };
  take(true);
  take(false);
  return offers;
}

export function asOffer(row: unknown, shops: CatalogShop[], country: string): SuggestedOffer | null {
  if (!row || typeof row !== "object") return null;
  const item = row as Record<string, unknown>;
  const url = typeof item.url === "string" ? item.url.trim() : "";
  return urlToOffer(url, shops, {
    title: typeof item.title === "string" ? item.title : "",
    price: typeof item.price === "string" || typeof item.price === "number" ? String(item.price) : "",
    currency: typeof item.currency === "string" ? item.currency : "",
    imageUrl: typeof item.imageUrl === "string" ? item.imageUrl : "",
    retailerName: typeof item.retailer === "string" ? item.retailer : "",
  }, country);
}

export function urlToOffer(
  rawUrl: string,
  shops: CatalogShop[],
  extra?: { title?: string; snippet?: string; price?: string; currency?: string; imageUrl?: string; retailerName?: string },
  country = "DE",
): SuggestedOffer | null {
  const localized = localizeProductUrl(rawUrl, country) ?? sanitizeUrl(rawUrl);
  if (!localized || !isProductUrl(localized)) return null;
  if (!urlMatchesRegion(localized, country)) return null;
  const catalog: Retailer[] = shops;
  const detected = detectRetailer(localized, catalog);
  if (!detected) return null;
  if (!shopServesRegion(detected.id, country)) return null;
  const region = resolveSearchRegion(country);
  const price = extra?.price?.replace(/[^0-9.,]/g, "") || priceFromText(`${extra?.title ?? ""} ${extra?.snippet ?? ""}`);
  const currency =
    extra?.currency === "USD" ||
    extra?.currency === "GBP" ||
    extra?.currency === "CHF" ||
    extra?.currency === "SEK" ||
    extra?.currency === "PLN" ||
    extra?.currency === "INR"
      ? extra.currency
      : region.currency;
  return {
    url: localized,
    title: (extra?.title ?? "").slice(0, 120),
    price,
    currency,
    retailerId: detected.id,
    imageUrl: extra?.imageUrl && extra.imageUrl.startsWith("http") ? extra.imageUrl : undefined,
  };
}

export function regionalizeOffers(
  offers: SuggestedOffer[],
  shops: CatalogShop[],
  country: string,
): SuggestedOffer[] {
  const seen = new Set<string>();
  const next: SuggestedOffer[] = [];
  for (const offer of offers) {
    const localized = urlToOffer(offer.url, shops, offer, country);
    if (!localized || seen.has(localized.url)) continue;
    seen.add(localized.url);
    next.push({ ...offer, ...localized });
    if (next.length >= MAX_OFFERS) break;
  }
  return next;
}

export function sanitizeUrl(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.toString();
  } catch {
    return "";
  }
}

export function priceFromText(text: string): string {
  const match = text.match(/(?:EUR|€)\s*(\d{1,5}(?:[.,]\d{1,2})?)|(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:€|EUR)/i);
  const raw = match?.[1] || match?.[2] || "";
  return raw.replace(",", ".");
}
