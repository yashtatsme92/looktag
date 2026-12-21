import type { ShopHit, ShopRegion, ShopSearchOutcome } from "./types.ts";

export const GOOGLE_CSE_URL = "https://www.googleapis.com/customsearch/v1";
const SEARCH_TIMEOUT_MS = 12_000;

function isTimeout(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String((error as { name?: unknown }).name ?? "") : "";
  return name === "TimeoutError" || name === "AbortError";
}

/** Google Custom Search with HTTP status & error metadata. The host lives only in this file. */
export async function searchWithMeta(
  query: string,
  region: ShopRegion,
  domains: string[],
  apiKey = "",
  cx = "",
): Promise<ShopSearchOutcome> {
  const key = apiKey.trim();
  const engine = cx.trim();
  if (!key || !engine || domains.length === 0) return { hits: [] };
  const siteClause = domains.map((host) => `site:${host}`).join(" OR ");
  const endpoint = `${GOOGLE_CSE_URL}?key=${encodeURIComponent(key)}&cx=${encodeURIComponent(
    engine,
  )}&q=${encodeURIComponent(`${query} ${region.name} ${siteClause}`)}&num=8&gl=${encodeURIComponent(
    region.id.toLowerCase(),
  )}`;
  let status: number | undefined;
  try {
    const response = await fetch(endpoint, {
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });
    status = response.status;
    if (!response.ok) return { hits: [], status };
    const body = (await response.json()) as {
      items?: { link?: string; title?: string; snippet?: string; pagemap?: { cse_thumbnail?: { src?: string }[] } }[];
    };
    const hits: ShopHit[] = [];
    for (const row of body.items ?? []) {
      if (!row.link) continue;
      hits.push({
        url: row.link,
        title: row.title,
        snippet: row.snippet,
        imageUrl: row.pagemap?.cse_thumbnail?.[0]?.src,
      });
    }
    return { hits, status };
  } catch (error) {
    return { hits: [], status, timedOut: isTimeout(error), error };
  }
}

/** Google Custom Search. The host lives only in this file. */
export async function search(
  query: string,
  region: ShopRegion,
  domains: string[],
  apiKey = "",
  cx = "",
): Promise<ShopHit[]> {
  const outcome = await searchWithMeta(query, region, domains, apiKey, cx);
  return outcome.hits;
}
