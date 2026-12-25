/** In-memory story-card renders per IP. 304s and cache hits are not counted. */

export const STORY_RENDER_LIMIT = 60;
export const STORY_RENDER_WINDOW_MS = 10 * 60 * 1000;

export type StoryLimitDecision = { ok: true } | { ok: false; retryAfter: number };

export function createStoryRenderLimiter(limit = STORY_RENDER_LIMIT, windowMs = STORY_RENDER_WINDOW_MS) {
  const hits = new Map<string, number[]>();
  return {
    allow(ip: string, at: number = Date.now()): StoryLimitDecision {
      const key = ip.trim() || "unknown";
      const recent = (hits.get(key) ?? []).filter((stamp) => at - stamp < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        const oldest = recent[0] ?? at;
        const retryAfter = Math.max(1, Math.ceil((windowMs - (at - oldest)) / 1000));
        return { ok: false, retryAfter };
      }
      recent.push(at);
      hits.set(key, recent);
      if (hits.size > 5_000) {
        for (const [name, stamps] of hits) {
          if (stamps.every((stamp) => at - stamp >= windowMs)) hits.delete(name);
        }
      }
      return { ok: true };
    },
  };
}

export const storyRenderLimiter = createStoryRenderLimiter();
