import { CREATOR_OG_CACHE_CONTROL } from "../../lib/og/creator-card.ts";

export type CreatorOgRecord = {
  displayName: string;
  handle: string;
  lookCount: number;
  looks: Array<{ imageSrc: string }>;
};

export type CreatorOgHttpDeps = {
  loadCreator: (handle: string) => Promise<CreatorOgRecord | null>;
  renderCard: (creator: CreatorOgRecord) => Promise<{ body: Buffer; contentType: string; etag: string }>;
  fallbackCard: () => Promise<{ body: Buffer; contentType: string; etag: string }>;
};

function notFound(): Response {
  return new Response("Not found", {
    status: 404,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

function imageResponse(
  request: Request,
  card: { body: Buffer; contentType: string; etag: string },
): Response {
  const headers = {
    "Content-Type": card.contentType,
    "Cache-Control": CREATOR_OG_CACHE_CONTROL,
    ETag: card.etag,
    "Content-Length": String(card.body.byteLength),
  };
  const inm = request.headers.get("if-none-match");
  if (inm && inm.split(",").map((part) => part.trim()).includes(card.etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(new Uint8Array(card.body), { status: 200, headers });
}

async function defaultDeps(): Promise<CreatorOgHttpDeps> {
  const [{ getSql }, { readPublicCreatorOg }, card] = await Promise.all([
    import("../../lib/db.ts"),
    import("./og-creator-load.ts"),
    import("../../lib/og/creator-card.server.ts"),
  ]);
  return {
    loadCreator: async (handle) => readPublicCreatorOg(await getSql(), handle),
    renderCard: (creator) => card.renderCreatorOgCard(creator),
    fallbackCard: () => card.readCreatorOgFallback(),
  };
}

/** GET /og/creator/$handle.png — 404 unknown/disabled; JPEG fallback if render fails. */
export async function handleCreatorOg(
  request: Request,
  rawHandle: string,
  deps?: CreatorOgHttpDeps,
): Promise<Response> {
  const resolved = deps ?? (await defaultDeps());
  let creator: CreatorOgRecord | null;
  try {
    creator = await resolved.loadCreator(rawHandle);
  } catch {
    return new Response("Share card unavailable", {
      status: 500,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  if (!creator) return notFound();
  try {
    const card = await resolved.renderCard(creator);
    return imageResponse(request, card);
  } catch {
    try {
      const fallback = await resolved.fallbackCard();
      return imageResponse(request, fallback);
    } catch {
      return notFound();
    }
  }
}
