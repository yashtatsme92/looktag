/** In-memory ~30 requests per minute for parse-link, keyed by signed-in user. */

export const PARSE_LINK_LIMIT = 30;
const WINDOW_MS = 60_000;

export function createParseLinkLimiter(limit = PARSE_LINK_LIMIT, windowMs = WINDOW_MS) {
  const hits = new Map<string, number[]>();
  return {
    allow(userId: string, at: number = Date.now()): boolean {
      const key = userId.trim() || "unknown";
      const recent = (hits.get(key) ?? []).filter((stamp) => at - stamp < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(at);
      hits.set(key, recent);
      if (hits.size > 5_000) {
        for (const [name, stamps] of hits) {
          if (stamps.every((stamp) => at - stamp >= windowMs)) hits.delete(name);
        }
      }
      return true;
    },
  };
}

export const parseLinkLimiter = createParseLinkLimiter();
