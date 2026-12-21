import type { ShopHit, ShopRegion, ShopSearchOutcome } from "./types.ts";

export const DUCKDUCKGO_SEARCH_URL = "https://html.duckduckgo.com/html/";
const SEARCH_TIMEOUT_MS = 12_000;

function isTimeout(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String((error as { name?: unknown }).name ?? "") : "";
  return name === "TimeoutError" || name === "AbortError";
}

/** DuckDuckGo HTML results with HTTP status & error metadata. The host lives only in this file. */
export async function searchWithMeta(
  query: string,
  region: ShopRegion,
  domains: string[],
): Promise<ShopSearchOutcome> {
  if (domains.length === 0) return { hits: [] };
  const siteClause = domains.map((host) => `site:${host}`).join(" OR ");
  const q = `${query} ${region.name} ${siteClause}`;
  const url = `${DUCKDUCKGO_SEARCH_URL}?q=${encodeURIComponent(q)}`;
  let html = "";
  let status: number | undefined;
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html",
      },
    });
    status = response.status;
    if (!response.ok) return { hits: [], status };
    html = await response.text();
  } catch (error) {
    return { hits: [], status, timedOut: isTimeout(error), error };
  }
  if (!html) return { hits: [], status };
  const hrefs = [
    ...html.matchAll(/uddg=([^&"]+)/g),
    ...html.matchAll(/class="result__a"[^>]*href="([^"]+)"/g),
  ]
    .map((match) => {
      try {
        return decodeURIComponent(match[1] ?? "");
      } catch {
        return match[1] ?? "";
      }
    })
    .filter((href) => href.startsWith("http"));
  return { hits: hrefs.map((href) => ({ url: href })), status };
}

/** DuckDuckGo HTML results. The host lives only in this file. */
export async function search(query: string, region: ShopRegion, domains: string[]): Promise<ShopHit[]> {
  const outcome = await searchWithMeta(query, region, domains);
  return outcome.hits;
}
