import { createHash, randomBytes } from "node:crypto";
import type { Sql } from "../../lib/providers/db/types.ts";
import { tagOffers, visualShopTarget } from "../../../packages/shared/src/offers.ts";
import type { ProductTag } from "../../../packages/shared/src/look-types.ts";
import { normalizeRetailerDomain } from "../../lib/ai/shop-telemetry.ts";
import { recordMetric as runtimeRecordMetric } from "../../lib/observability/runtime.ts";

export const SHOP_SURFACES = ["look_page", "drawer", "profile"] as const;
export type ShopSurface = (typeof SHOP_SURFACES)[number];
/** Prometheus exposes this OTLP counter as `looktag_shop_clicks_total`. */
export const SHOP_CLICKS_METRIC = "looktag.shop.clicks";

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const BOT_RE = /bot|crawler|spider|crawling|facebookexternalhit|facebot|whatsapp|telegram|discord|embedly|pinterest|preview|ia_archiver|semrush|ahrefs|headless|python-requests|curl\/|wget|go-http-client|okhttp|axios|node-fetch/i;

export function parseSurface(value: string | null | undefined): ShopSurface {
  return (SHOP_SURFACES as readonly string[]).includes(value ?? "") ? (value as ShopSurface) : "look_page";
}

export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  const ua = (userAgent ?? "").trim();
  return !ua || BOT_RE.test(ua);
}

export function validId(value: unknown): value is string {
  return typeof value === "string" && ID_RE.test(value);
}

/** Only absolute http(s) URLs with a host. Rejects javascript:, data:, protocol-relative and relative URLs. */
export function safeShopUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!/^https?:\/\//i.test(value)) return null;
  try {
    const url = new URL(value);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || !url.hostname || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function viewerRegion(country: string | null | undefined): string {
  const raw = String(country ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(raw) && raw !== "XX" && raw !== "T1" ? raw : "unknown";
}

function parseTags(tagsJson: string): ProductTag[] {
  try {
    const parsed: unknown = JSON.parse(tagsJson);
    return Array.isArray(parsed) ? (parsed as ProductTag[]) : [];
  } catch {
    return [];
  }
}

/**
 * The stored destination for a piece. The default is the visual shop target
 * (as worn, else the first live page). A `requested` URL is honoured only when
 * it exactly matches one of the piece's own stored URLs, so the query string
 * can pick between stored offers but can never introduce a new destination.
 */
export function resolveShopDestination(tag: ProductTag, requested?: string | null): string | null {
  const stored = [tag.wornUrl, ...tagOffers(tag).map((offer) => offer.url), tag.url]
    .map((url) => safeShopUrl(url))
    .filter((url): url is string => Boolean(url));
  if (requested) {
    const wanted = safeShopUrl(requested);
    if (wanted && stored.includes(wanted)) return wanted;
  }
  return safeShopUrl(visualShopTarget(tag)?.url);
}

export type ShopClickRow = {
  lookId: string;
  pieceId: string;
  creatorUserId: string;
  retailerDomain: string | null;
  destinationUrl: string;
  surface: ShopSurface;
  viewerRegion: string;
  affiliateNetwork?: string | null;
  clickRef?: string | null;
};

export async function insertShopClick(sql: Sql, row: ShopClickRow): Promise<void> {
  await sql`
    insert into shop_clicks (id, look_id, piece_id, creator_user_id, retailer_domain, destination_url,
      source_surface, viewer_region, affiliate_network, click_ref)
    values (${randomBytes(16).toString("hex")}, ${row.lookId}, ${row.pieceId}, ${row.creatorUserId},
      ${row.retailerDomain}, ${row.destinationUrl}, ${row.surface}, ${row.viewerRegion},
      ${row.affiliateNetwork ?? null}, ${row.clickRef ?? null})
  `;
}

export type PublishedLookRow = { user_id: string; tags_json: string };

export async function loadPublishedLook(sql: Sql, lookId: string): Promise<PublishedLookRow | null> {
  const rows = await sql<PublishedLookRow>`
    select user_id, tags_json from looks where id = ${lookId} and published = true limit 1
  `;
  return rows[0] ?? null;
}

export type ShopOutDeps = {
  loadLook: (lookId: string) => Promise<PublishedLookRow | null>;
  recordClick: (row: ShopClickRow) => Promise<void>;
  recordMetric?: (name: string, value: number, attributes: Record<string, string>) => void;
  /** Rate limit for the DB insert only. Returning false skips the insert; the redirect still happens. */
  allowRecord?: () => boolean;
  logError?: (message: string, error: unknown) => void;
};

const NO_STORE = "no-store, no-cache, must-revalidate, private";

function notFound(): Response {
  return new Response("Not found", { status: 404, headers: { "content-type": "text/plain", "cache-control": NO_STORE } });
}

/**
 * GET /out/piece/:lookId/:pieceId — looks up the stored shop URL and 302s to
 * it. Click recording and telemetry are best effort: neither can fail the
 * shopper's redirect.
 */
export async function handleShopOut(
  request: Request,
  params: { lookId: string; pieceId: string },
  deps: ShopOutDeps,
): Promise<Response> {
  if (!validId(params.lookId) || !validId(params.pieceId)) return notFound();
  const look = await deps.loadLook(params.lookId).catch(() => null);
  if (!look) return notFound();
  const tag = parseTags(look.tags_json).find((item) => item?.id === params.pieceId);
  if (!tag) return notFound();
  const query = new URL(request.url).searchParams;
  const destination = resolveShopDestination(tag, query.get("to"));
  if (!destination) return notFound();

  if (!isBotUserAgent(request.headers.get("user-agent"))) {
    const surface = parseSurface(query.get("surface"));
    const retailerDomain = normalizeRetailerDomain(destination);
    const region = viewerRegion(request.headers.get("cf-ipcountry") ?? request.headers.get("x-country-code"));
    const log = deps.logError ?? ((message, error) => console.error(message, error));
    try {
      (deps.recordMetric ?? defaultRecordMetric)(SHOP_CLICKS_METRIC, 1, {
        retailer_domain: retailerDomain ?? "other",
        region,
        surface,
      });
    } catch (error) {
      log("[out/piece] metric failed", error);
    }
    let allowed = true;
    try {
      allowed = deps.allowRecord ? deps.allowRecord() : true;
    } catch {
      allowed = false;
    }
    if (allowed) try {
      // Fire and forget: the redirect never waits on the database.
      void Promise.resolve()
        .then(() =>
          deps.recordClick({
            lookId: params.lookId,
            pieceId: params.pieceId,
            creatorUserId: look.user_id,
            retailerDomain,
            destinationUrl: destination,
            surface,
            viewerRegion: region,
          }),
        )
        .catch((error) => log("[out/piece] click insert failed", error));
    } catch (error) {
      log("[out/piece] click insert failed", error);
    }
  }

  return new Response(null, {
    status: 302,
    headers: { location: destination, "cache-control": NO_STORE, "referrer-policy": "no-referrer-when-downgrade" },
  });
}

function defaultRecordMetric(name: string, value: number, attributes: Record<string, string>) {
  runtimeRecordMetric(name, value, { type: "counter", description: "Outbound Shop clicks", attributes });
}

// ---- look views -----------------------------------------------------------

export function hashViewSession(lookId: string, sessionId: string): string {
  return createHash("sha256").update(`${lookId}:${sessionId}`, "utf8").digest("hex");
}

export function validViewInput(input: unknown): input is { lookId: string; sessionId: string } {
  if (!input || typeof input !== "object") return false;
  const value = input as Record<string, unknown>;
  return validId(value.lookId) && typeof value.sessionId === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(value.sessionId);
}

/**
 * Counts one view per look, tab session and day. Skips bots, unpublished looks
 * and the creator's own views. Returns true when a new view was stored.
 */
export async function recordLookView(
  sql: Sql,
  input: { lookId: string; sessionId: string; viewerUserId?: string | null; userAgent?: string | null },
): Promise<boolean> {
  if (isBotUserAgent(input.userAgent)) return false;
  const look = await loadPublishedLook(sql, input.lookId);
  if (!look) return false;
  if (input.viewerUserId && input.viewerUserId === look.user_id) return false;
  const rows = await sql<{ look_id: string }>`
    insert into look_views (look_id, day, session_hash)
    values (${input.lookId}, current_date, ${hashViewSession(input.lookId, input.sessionId)})
    on conflict do nothing returning look_id
  `;
  return Boolean(rows[0]);
}

// ---- insights -------------------------------------------------------------

export type LookInsight = {
  lookId: string;
  title: string;
  imageSrc: string;
  views: number;
  shopClicks: number;
  topRetailer: string | null;
};
export type PieceInsight = {
  lookId: string;
  pieceId: string;
  label: string;
  brand: string;
  retailerDomain: string | null;
  shopClicks: number;
};
export type CreatorInsights = {
  totalViews: number;
  totalShopClicks: number;
  looks: LookInsight[];
  pieces: PieceInsight[];
};

/** Counts for the signed-in creator's own published looks only (joined on looks.user_id). */
export async function readCreatorInsights(sql: Sql, userId: string): Promise<CreatorInsights> {
  const looks = await sql<{ id: string; title: string; image_src: string; tags_json: string; created_at: string | number }>`
    select id, title, image_src, tags_json, created_at from looks
    where user_id = ${userId} and published = true
    order by created_at desc limit 200
  `;
  if (looks.length === 0) return { totalViews: 0, totalShopClicks: 0, looks: [], pieces: [] };
  const views = await sql<{ look_id: string; views: string | number }>`
    select v.look_id, count(*) as views from look_views v
    join looks l on l.id = v.look_id and l.user_id = ${userId} and l.published = true
    group by v.look_id
  `;
  const clicks = await sql<{ look_id: string; piece_id: string; retailer_domain: string | null; clicks: string | number }>`
    select c.look_id, c.piece_id, c.retailer_domain, count(*) as clicks from shop_clicks c
    join looks l on l.id = c.look_id and l.user_id = ${userId} and l.published = true
    where c.creator_user_id = ${userId}
    group by c.look_id, c.piece_id, c.retailer_domain
  `;
  const viewsByLook = new Map(views.map((row) => [row.look_id, Number(row.views)]));
  const pieces = new Map<string, PieceInsight>();
  const lookClicks = new Map<string, Map<string, number>>();
  const tagsByLook = new Map(looks.map((look) => [look.id, parseTags(look.tags_json)]));
  for (const row of clicks) {
    const count = Number(row.clicks);
    const key = `${row.look_id}:${row.piece_id}`;
    const tag = tagsByLook.get(row.look_id)?.find((item) => item?.id === row.piece_id);
    const piece = pieces.get(key) ?? {
      lookId: row.look_id,
      pieceId: row.piece_id,
      label: tag?.name?.trim() || "Piece",
      brand: tag?.brand?.trim() || "",
      retailerDomain: null,
      shopClicks: 0,
    };
    piece.shopClicks += count;
    pieces.set(key, piece);
    const perRetailer = lookClicks.get(row.look_id) ?? new Map<string, number>();
    const domain = row.retailer_domain ?? "";
    perRetailer.set(domain, (perRetailer.get(domain) ?? 0) + count);
    lookClicks.set(row.look_id, perRetailer);
    // A piece's retailer is the one it was clicked through to most.
    const pieceTop = clicks
      .filter((item) => item.look_id === row.look_id && item.piece_id === row.piece_id)
      .sort((a, b) => Number(b.clicks) - Number(a.clicks) || String(a.retailer_domain).localeCompare(String(b.retailer_domain)))[0];
    piece.retailerDomain = pieceTop?.retailer_domain ?? null;
  }
  const lookRows: LookInsight[] = looks.map((look) => {
    const perRetailer = lookClicks.get(look.id);
    const shopClicks = perRetailer ? [...perRetailer.values()].reduce((sum, n) => sum + n, 0) : 0;
    const top = perRetailer
      ? [...perRetailer.entries()].filter(([domain]) => domain).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null
      : null;
    return {
      lookId: look.id,
      title: look.title.trim() || "Untitled",
      imageSrc: look.image_src,
      views: viewsByLook.get(look.id) ?? 0,
      shopClicks,
      topRetailer: top,
    };
  });
  const pieceRows = [...pieces.values()].sort((a, b) => b.shopClicks - a.shopClicks || a.label.localeCompare(b.label));
  return {
    totalViews: lookRows.reduce((sum, look) => sum + look.views, 0),
    totalShopClicks: lookRows.reduce((sum, look) => sum + look.shopClicks, 0),
    looks: lookRows,
    pieces: pieceRows,
  };
}

export type InsightsDeps = {
  readUser: (request: Request) => Promise<{ id: string } | null>;
  read: (userId: string) => Promise<CreatorInsights>;
};

export async function handleInsights(request: Request, deps: InsightsDeps): Promise<Response> {
  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  const user = await deps.readUser(request).catch(() => null);
  if (!user) return json({ error: "Unauthorized" }, 401);
  try {
    return json(await deps.read(user.id), 200);
  } catch (error) {
    console.error("[api/v1/me/insights] failed", error);
    return json({ error: "Internal server error" }, 500);
  }
}
