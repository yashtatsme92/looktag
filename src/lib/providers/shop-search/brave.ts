import type { ShopHit, ShopRegion, ShopSearchOutcome } from "./types.ts";

export const BRAVE_SEARCH_URL = "https://api.search.brave.com/res/v1/web/search";
const SEARCH_TIMEOUT_MS = 12_000;

function isTimeout(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String((error as { name?: unknown }).name ?? "") : "";
  return name === "TimeoutError" || name === "AbortError";
}

/** Brave web search with HTTP status & error metadata. The host lives only in this file. */
export async function searchWithMeta(
  query: string,
  region: ShopRegion,
  domains: string[],
  apiKey = "",
): Promise<ShopSearchOutcome> {
  const key = apiKey.trim();
  if (!key || domains.length === 0) return { hits: [] };
  const siteClause = domains.map((host) => `site:${host}`).join(" OR ");
  const endpoint = `${BRAVE_SEARCH_URL}?q=${encodeURIComponent(
    `${query} ${region.name} ${siteClause}`,
  )}&count=10&country=${encodeURIComponent(region.id.toLowerCase())}`;
  let status: number | undefined;
  try {
    const response = await fetch(endpoint, {
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      headers: { Accept: "application/json", "X-Subscription-Token": key },
    });
    status = response.status;
    if (!response.ok) return { hits: [], status };
    const body = (await response.json()) as {
      web?: { results?: { url?: string; title?: string; description?: string; thumbnail?: { src?: string } }[] };
    };
    const hits: ShopHit[] = [];
    for (const row of body.web?.results ?? []) {
      if (!row.url) continue;
      hits.push({
        url: row.url,
        title: row.title,
        snippet: row.description,
        imageUrl: row.thumbnail?.src,
      });
    }
    return { hits, status };
  } catch (error) {
    return { hits: [], status, timedOut: isTimeout(error), error };
  }
}

/** Brave web search. The host lives only in this file. */
export async function search(
  query: string,
  region: ShopRegion,
  domains: string[],
  apiKey = "",
): Promise<ShopHit[]> {
  const outcome = await searchWithMeta(query, region, domains, apiKey);
  return outcome.hits;
}
