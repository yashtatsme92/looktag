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
  recordSearchStage,
  recordShopProbe,
  type SearchDropReason,
  type ShopTrigger,
} from "./shop-telemetry.ts";

const MAX_OFFERS = 4;
const RECALL_DOMAIN_LIMIT = 4;
const QUOTA_DOMAIN_LIMIT = 6;
const RECALL_TIMEOUT_MS = 4_000;
const QUOTA_BATCH_SIZE = 3;
const QUOTA_BATCH_LIMIT = 2;

export type BraveSearchMode = "max-recall" | "quota";

export function parseBraveSearchMode(value: string | undefined | null): BraveSearchMode | null {
  const next = value?.trim().toLowerCase();
  if (next === "max-recall" || next === "quota") return next;
  return null;
}

/** `BRAVE_SEARCH_MODE`, then a settings value, else `max-recall`. */
export function resolveBraveSearchMode(
  env: { BRAVE_SEARCH_MODE?: string } = process.env,
  settingsMode?: string | null,
): BraveSearchMode {
  return parseBraveSearchMode(env.BRAVE_SEARCH_MODE) ?? parseBraveSearchMode(settingsMode) ?? "max-recall";
}

export async function loadBraveSearchMode(config: { braveSearchMode?: string | null }): Promise<BraveSearchMode> {
  const fromEnv = parseBraveSearchMode(process.env.BRAVE_SEARCH_MODE);
  if (fromEnv) return fromEnv;
  const fromConfig = parseBraveSearchMode(config.braveSearchMode);
  if (fromConfig) return fromConfig;
  if (process.env.NODE_TEST_CONTEXT) return "max-recall";
  try {
    const { readSettings } = await import("../settings/store.server.ts");
    const settings = await readSettings();
    return parseBraveSearchMode(settings.braveSearchMode) ?? "max-recall";
  } catch {
    return "max-recall";
  }
}

export type SearchProbeOptions = {
  trigger?: ShopTrigger;
  lookup?: (hostname: string) => Promise<string[]>;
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
  const mode = await loadBraveSearchMode(config);
  const domains = pickSearchDomains(shops, region.id, mode === "quota" ? QUOTA_DOMAIN_LIMIT : RECALL_DOMAIN_LIMIT);
  if (domains.length === 0) return [];
  const batches =
    mode === "quota"
      ? chunk(domains, QUOTA_BATCH_SIZE)
          .slice(0, QUOTA_BATCH_LIMIT)
          .map((group) => ({ domains: group, timeoutMs: undefined as number | undefined }))
      : domains.map((domain) => ({ domains: [domain], timeoutMs: RECALL_TIMEOUT_MS as number | undefined }));

  const outcomes = await Promise.all(
    batches.map(async (batch) => {
      const started = Date.now();
      const outcome = await searchEngineWithMeta(
        "brave",
        query,
        { id: region.id, name: region.name },
        batch.domains,
        { braveApiKey: key },
        { trigger: options?.trigger, timeoutMs: batch.timeoutMs },
      );
      return { ...outcome, domains: batch.domains, durationMs: Date.now() - started };
    }),
  );

  const hits = outcomes.flatMap((outcome) => outcome.hits);
  const anyOk = outcomes.some(
    (outcome) => typeof outcome.status === "number" && outcome.status >= 200 && outcome.status < 300,
  );
  const collected = collectShopOffers({
    hits,
    shops,
    country: config.country || region.id,
    domains,
    query,
    allowSimilar: anyOk,
  });

  for (const outcome of outcomes) {
    const batchOffers = collected.offers.filter((offer) => offerMatchesDomains(offer.url, outcome.domains));
    recordSearchProbes({
      provider: "brave",
      region: region.id,
      domains: outcome.domains,
      offers: batchOffers,
      status: outcome.status,
      timedOut: outcome.timedOut,
      error: outcome.error,
      durationMs: outcome.durationMs,
      trigger: options?.trigger,
    });
  }
  recordSearchStage({
    mode,
    rawHits: hits.length,
    dropped: collected.dropped,
    query,
    offerCount: collected.offers.length,
  });
  return collected.offers;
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
    const localized = urlToOffer(offer.url, shops, offer, country) ?? preserveShopLink(offer, shops, country);
    if (!localized || seen.has(localized.url)) continue;
    seen.add(localized.url);
    next.push({ ...offer, ...localized, price: localized.price });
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

export type ShopSearchDrop = { url: string; reason: SearchDropReason };

export type ShopHitLike = { url: string; title?: string; snippet?: string; imageUrl?: string };

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) out.push(items.slice(index, index + size));
  return out;
}

function offerHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\d?\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function offerMatchesDomains(url: string, domains: string[]): boolean {
  const host = offerHost(url);
  if (!host) return false;
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

function bucketKey(url: string, domains: string[]): string {
  const host = offerHost(url);
  if (!host) return "";
  return domains.find((domain) => host === domain || host.endsWith(`.${domain}`)) ?? host;
}

export function isActionableShopPath(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/") return false;
  const segments = path.split("/").filter(Boolean);
  if (segments.length === 0) return false;
  return !segments.every((segment) => /^[a-z]{2}([_-][a-z]{2})?$/i.test(segment));
}

export function roundRobinOffers(groups: SuggestedOffer[][], limit = MAX_OFFERS): SuggestedOffer[] {
  const queues = groups.map((group) => [...group]);
  const seen = new Set<string>();
  const out: SuggestedOffer[] = [];
  while (out.length < limit) {
    let progressed = false;
    for (const queue of queues) {
      while (queue.length > 0) {
        const offer = queue.shift();
        if (!offer || seen.has(offer.url)) continue;
        seen.add(offer.url);
        out.push(offer);
        progressed = true;
        break;
      }
      if (out.length >= limit) break;
    }
    if (!progressed) break;
  }
  return out;
}

function pushBucket(map: Map<string, SuggestedOffer[]>, key: string, offer: SuggestedOffer) {
  const bucket = map.get(key);
  if (bucket) bucket.push(offer);
  else map.set(key, [offer]);
}

function orderedGroups(map: Map<string, SuggestedOffer[]>, domains: string[]): SuggestedOffer[][] {
  const keys = [...domains];
  for (const key of map.keys()) {
    if (!keys.includes(key)) keys.push(key);
  }
  return keys.map((key) => map.get(key) ?? []).filter((group) => group.length > 0);
}

function preserveShopLink(
  offer: SuggestedOffer,
  shops: CatalogShop[],
  country: string,
): SuggestedOffer | null {
  const localized = localizeProductUrl(offer.url, country) ?? sanitizeUrl(offer.url);
  if (!localized || !urlMatchesRegion(localized, country)) return null;
  const detected = detectRetailer(localized, shops);
  if (!detected || !shopServesRegion(detected.id, country)) return null;
  if (isProductUrl(localized)) return null;
  let path = "/";
  try {
    path = new URL(localized).pathname;
  } catch {
    return null;
  }
  if (!isActionableShopPath(path)) return null;
  const region = resolveSearchRegion(country);
  return {
    ...offer,
    url: localized,
    title: offer.title.slice(0, 120),
    price: "",
    currency: offer.currency || region.currency,
    retailerId: detected.id,
  };
}

function similarOffer(
  domain: string,
  shops: CatalogShop[],
  country: string,
  query: string,
): SuggestedOffer | null {
  const shop = shops.find((row) =>
    row.domains.some((item) => item.replace(/^www\./, "").toLowerCase() === domain),
  );
  const region = resolveSearchRegion(country);
  const cc = region.id.toLowerCase();
  const lang = region.language;
  const q = encodeURIComponent(query.trim());
  let path = `/search?q=${q}`;
  const shopId = shop?.id;
  if (shopId === "zara" || shopId === "massimodutti" || shopId === "mango" || shopId === "uniqlo") {
    path = `/${cc}/${lang}/search?q=${q}`;
  } else if (shopId === "hm") {
    path = `/${lang}_${cc}/search?q=${q}`;
  } else if (shopId === "cos" || shopId === "arket" || shopId === "stories") {
    path = `/en-${cc}/search?q=${q}`;
  } else if (shopId === "asos" || shopId === "sezane") {
    path = `/${cc}/search?q=${q}`;
  }
  const url = `https://www.${domain}${path}`;
  if (shop && !shopServesRegion(shop.id, country)) return null;
  if (!urlMatchesRegion(url, country)) return null;
  return {
    url,
    title: `Shop similar at ${shop?.name || domain}`.slice(0, 120),
    price: "",
    currency: region.currency,
    retailerId: shop?.id || domain,
  };
}

export function collectShopOffers(input: {
  hits: ShopHitLike[];
  shops: CatalogShop[];
  country: string;
  domains: string[];
  query?: string;
  allowSimilar?: boolean;
}): { offers: SuggestedOffer[]; dropped: ShopSearchDrop[] } {
  const strict = new Map<string, SuggestedOffer[]>();
  const relaxed = new Map<string, SuggestedOffer[]>();
  const dropped: ShopSearchDrop[] = [];
  for (const hit of input.hits) {
    const raw = hit.url?.trim() ?? "";
    const localized = localizeProductUrl(raw, input.country) ?? sanitizeUrl(raw);
    if (!localized) {
      dropped.push({ url: raw, reason: "unknown_shop" });
      continue;
    }
    const detected = detectRetailer(localized, input.shops);
    if (!detected) {
      dropped.push({ url: localized, reason: "unknown_shop" });
      continue;
    }
    if (!shopServesRegion(detected.id, input.country) || !urlMatchesRegion(localized, input.country)) {
      dropped.push({ url: localized, reason: "region" });
      continue;
    }
    const strictOffer = urlToOffer(localized, input.shops, hit, input.country);
    const key = bucketKey(localized, input.domains);
    if (strictOffer) {
      pushBucket(strict, key, strictOffer);
      continue;
    }
    let path = "/";
    try {
      path = new URL(localized).pathname;
    } catch {
      path = "/";
    }
    if (!isActionableShopPath(path)) {
      dropped.push({ url: localized, reason: "not_pdp" });
      continue;
    }
    const region = resolveSearchRegion(input.country);
    dropped.push({ url: localized, reason: "not_pdp" });
    pushBucket(relaxed, key, {
      url: localized,
      title: (hit.title?.trim() || `Shop similar at ${detected.name}`).slice(0, 120),
      price: "",
      currency: region.currency,
      retailerId: detected.id,
      imageUrl: hit.imageUrl && hit.imageUrl.startsWith("http") ? hit.imageUrl : undefined,
    });
  }

  const strictOffers = roundRobinOffers(orderedGroups(strict, input.domains));
  const relaxedOffers = roundRobinOffers(orderedGroups(relaxed, input.domains));
  const seen = new Set<string>();
  const offers: SuggestedOffer[] = [];
  for (const offer of [...strictOffers, ...relaxedOffers]) {
    if (seen.has(offer.url) || offers.length >= MAX_OFFERS) continue;
    seen.add(offer.url);
    offers.push(offer);
  }
  if (offers.length === 0 && input.allowSimilar) {
    for (const domain of input.domains) {
      if (offers.length >= MAX_OFFERS) break;
      const offer = similarOffer(domain, input.shops, input.country, input.query ?? "");
      if (!offer || seen.has(offer.url)) continue;
      seen.add(offer.url);
      offers.push(offer);
    }
  }
  return { offers, dropped };
}
