import { CREATOR_OG_CACHE_CONTROL } from "../../lib/og/creator-card.ts";
import { storyRenderLimiter, type StoryLimitDecision } from "../../lib/og/story-limit.ts";
import { storyPieceLines, type StoryCreatorCardInput, type StoryLookCardInput } from "../../lib/og/story-card.ts";
import type { RenderedStoryCard } from "../../lib/og/story-card.server.ts";

export type StoryCacheEntry = { etag: string; body: Buffer };

const memoryCache = new Map<string, StoryCacheEntry>();
const inflight = new Map<string, Promise<StoryCacheEntry>>();

export function resetStoryCardCacheForTests(): void {
  memoryCache.clear();
  inflight.clear();
}

export function storyClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "";
  const first = forwarded.split(",")[0]?.trim();
  return first || "unknown";
}

/** `$id` / `$handle` include the `.png` suffix. Missing suffix is a 404, not a render. */
export function storyPngStem(param: string): string | null {
  let value = param;
  try {
    value = decodeURIComponent(param);
  } catch {
    value = param;
  }
  if (!value.toLowerCase().endsWith(".png")) return null;
  const stem = value.slice(0, -4).trim();
  if (!stem || /[\\/]/.test(stem)) return null;
  return stem;
}

export function storySuffixMiss(): Response {
  return new Response("Not found", {
    status: 404,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

function notFound(): Response {
  return storySuffixMiss();
}

function unavailable(): Response {
  return new Response("Couldn't prepare the Story card", {
    status: 503,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

function tooMany(retryAfter: number): Response {
  return new Response("Too many story cards", {
    status: 429,
    headers: {
      "Cache-Control": "private, no-store",
      "Retry-After": String(retryAfter),
      "X-Robots-Tag": "noindex",
    },
  });
}

function imageResponse(request: Request, card: StoryCacheEntry, status: 200 | 304): Response {
  const headers: Record<string, string> = {
    "Content-Type": "image/png",
    "Cache-Control": CREATOR_OG_CACHE_CONTROL,
    ETag: card.etag,
    "X-Robots-Tag": "noindex",
  };
  if (status === 200) headers["Content-Length"] = String(card.body.byteLength);
  if (status === 304) return new Response(null, { status: 304, headers });
  return new Response(new Uint8Array(card.body), { status: 200, headers });
}

function ifNoneMatch(request: Request, etag: string): boolean {
  const inm = request.headers.get("if-none-match");
  if (!inm) return false;
  return inm.split(",").some((part) => part.trim() === etag);
}

export type StoryCardDeps<T> = {
  load: () => Promise<T | null>;
  cacheKey: (record: T) => string;
  render: (record: T) => Promise<RenderedStoryCard>;
  limiter?: { allow(ip: string, at?: number): StoryLimitDecision };
  cache?: Map<string, StoryCacheEntry>;
  clientIp?: string;
  now?: number;
};

export async function handleStoryCard<T>(request: Request, deps: StoryCardDeps<T>): Promise<Response> {
  let record: T | null;
  try {
    record = await deps.load();
  } catch {
    return unavailable();
  }
  if (!record) return notFound();
  const key = deps.cacheKey(record);
  const cache = deps.cache ?? memoryCache;
  const cached = cache.get(key);
  if (cached && ifNoneMatch(request, cached.etag)) return imageResponse(request, cached, 304);
  if (cached) return imageResponse(request, cached, 200);

  const limiter = deps.limiter ?? storyRenderLimiter;
  let pending = inflight.get(key);
  if (!pending) {
    const decision = limiter.allow(deps.clientIp ?? storyClientIp(request), deps.now);
    if (!decision.ok) return tooMany(decision.retryAfter);
    pending = deps
      .render(record)
      .then((rendered) => {
        const entry = { etag: rendered.etag, body: rendered.body };
        cache.set(key, entry);
        return entry;
      })
      .finally(() => {
        inflight.delete(key);
      });
    inflight.set(key, pending);
  }

  try {
    const entry = await pending;
    if (ifNoneMatch(request, entry.etag)) return imageResponse(request, entry, 304);
    return imageResponse(request, entry, 200);
  } catch {
    return unavailable();
  }
}

type StoryLookRecord = StoryLookCardInput & { imageSrc?: string; updatedAt?: number };

async function defaultLookDeps(id: string): Promise<StoryCardDeps<StoryLookRecord>> {
  const [{ getSql }, { readPublicStoryLook }, card] = await Promise.all([
    import("../../lib/db.ts"),
    import("./story-look-load.ts"),
    import("../../lib/og/story-card.server.ts"),
  ]);
  return {
    load: async () => readPublicStoryLook(await getSql(), id),
    cacheKey: (look) =>
      `look:${look.id}:${look.updatedAt ?? 0}:${look.imageSrc ?? ""}:${look.title}:${look.handle ?? ""}:${storyPieceLines(look.pieces).join("\n")}`,
    render: (look) => card.renderStoryLookCard(look, { imageSrc: look.imageSrc }),
  };
}

async function defaultCreatorDeps(handle: string): Promise<StoryCardDeps<StoryCreatorCardInput>> {
  const [{ getSql }, { readPublicCreatorOg }, card] = await Promise.all([
    import("../../lib/db.ts"),
    import("./og-creator-load.ts"),
    import("../../lib/og/story-card.server.ts"),
  ]);
  return {
    load: async () => readPublicCreatorOg(await getSql(), handle),
    cacheKey: (creator) =>
      `creator:${creator.handle}:${creator.lookCount}:${creator.displayName}:${(creator.looks ?? []).map((look) => look.imageSrc ?? "").join("|")}`,
    render: (creator) => card.renderStoryCreatorCard(creator),
  };
}

export async function handleStoryLook(request: Request, rawId: string, deps?: StoryCardDeps<StoryLookRecord>): Promise<Response> {
  return handleStoryCard(request, deps ?? (await defaultLookDeps(rawId)));
}

export async function handleStoryCreator(request: Request, rawHandle: string, deps?: StoryCardDeps<StoryCreatorCardInput>): Promise<Response> {
  return handleStoryCard(request, deps ?? (await defaultCreatorDeps(rawHandle)));
}
