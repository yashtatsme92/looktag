/**
 * In-memory limit for the public (signed-out) username availability check.
 * 60 checks a minute per client address. The address is only a map key here;
 * it is never stored. Sign-up itself re-checks atomically, so this only stops
 * scripted scanning of which names are taken.
 */
export const CHECK_LIMIT = 60;
const WINDOW_MS = 60_000;

export function createCheckLimiter(limit = CHECK_LIMIT, windowMs = WINDOW_MS) {
  const hits = new Map<string, number[]>();
  return {
    /** True when this call is allowed (and counted). */
    allow(key: string, at: number = Date.now()): boolean {
      const recent = (hits.get(key) ?? []).filter((stamp) => at - stamp < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(at);
      hits.set(key, recent);
      if (hits.size > 5_000) {
        for (const [name, stamps] of hits) if (stamps.every((stamp) => at - stamp >= windowMs)) hits.delete(name);
      }
      return true;
    },
  };
}

export const publicCheckLimiter = createCheckLimiter();
