const WINDOW_MS = 60_000;
const LIMIT = 60;
const MAX_CLIENTS = 4096;

export function createPieceEventLimiter(limit = LIMIT, windowMs = WINDOW_MS, maxClients = MAX_CLIENTS) {
  const hits = new Map<string, number[]>();
  return {
    allow(key: string, now = Date.now()): boolean {
      for (const [client, stamps] of hits) {
        const recent = stamps.filter((at) => now - at < windowMs);
        if (recent.length) hits.set(client, recent);
        else hits.delete(client);
      }
      const recent = hits.get(key);
      if (recent && recent.length >= limit) return false;
      if (!recent && hits.size >= maxClients) {
        const oldest = hits.keys().next().value;
        if (oldest !== undefined) hits.delete(oldest);
      }
      hits.set(key, [...(recent ?? []), now]);
      return true;
    },
  };
}

export const pieceEventLimiter = createPieceEventLimiter();
