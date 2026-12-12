import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Sql } from "../../lib/providers/db/types.ts";

export type PieceEvent = "view" | "save" | "click";

export const VISITOR_COOKIE = "lt_piece_visitor";
const visitorSecretState = globalThis as typeof globalThis & { __looktagPieceVisitorSecret__?: string };

function visitorSecret(): string | null {
  const configured = process.env.PIECE_VISITOR_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") return null;
  visitorSecretState.__looktagPieceVisitorSecret__ ??= randomBytes(32).toString("base64url");
  return visitorSecretState.__looktagPieceVisitorSecret__;
}

export function pieceTrackingEnabled(): boolean {
  return visitorSecret() !== null;
}

export function newPieceVisitorIdentity(): { id: string; token: string } | null {
  const secret = visitorSecret();
  if (!secret) return null;
  const id = randomBytes(32).toString("base64url");
  const signature = createHmac("sha256", secret).update(id).digest("base64url");
  return { id, token: `${id}.${signature}` };
}

export function readPieceVisitorIdentity(cookieHeader: string | null): string | null {
  const secret = visitorSecret();
  if (!secret) return null;
  const cookie = cookieHeader?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${VISITOR_COOKIE}=`));
  const token = cookie?.slice(VISITOR_COOKIE.length + 1) ?? "";
  const [id, signature, extra] = token.split(".");
  if (extra !== undefined || !/^[A-Za-z0-9_-]{43}$/.test(id ?? "") || !/^[A-Za-z0-9_-]{43}$/.test(signature ?? "")) {
    return null;
  }
  const expected = createHmac("sha256", secret).update(id!).digest();
  const supplied = Buffer.from(signature!, "base64url");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected) ? id! : null;
}

export function pieceVisitorCookie(token: string, secure: boolean): string {
  return `${VISITOR_COOKIE}=${token}; Path=/api/v1/piece-events; Max-Age=2592000; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}

export function clearPieceVisitorCookie(secure: boolean): string {
  return `${VISITOR_COOKIE}=; Path=/api/v1/piece-events; Max-Age=0; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}

export function hashVisitorId(visitorId: string): string {
  return createHash("sha256").update(visitorId, "utf8").digest("hex");
}

export async function recordPieceEvents(
  sql: Sql,
  input: { lookId: string; pieceIds: string[]; event: PieceEvent; visitorId?: string },
) {
  await sql`delete from look_piece_view_dedup where day < current_date - 30`;
  const rows = await sql<{ tags_json: string }>`
    select tags_json from looks where id = ${input.lookId} and published = true limit 1
  `;
  if (!rows[0]) return 0;
  let tags: Array<{ id?: unknown }> = [];
  try {
    const parsed: unknown = JSON.parse(rows[0].tags_json);
    if (Array.isArray(parsed)) tags = parsed;
  } catch {
    return 0;
  }
  const validIds = new Set(tags.map((tag) => tag?.id).filter((id): id is string => typeof id === "string"));
  const uniqueIds = [...new Set(input.pieceIds)].filter((id) => validIds.has(id));
  let recorded = 0;
  const visitorHash = input.event === "view" && input.visitorId ? hashVisitorId(input.visitorId) : null;
  for (const pieceId of uniqueIds) {
    if (input.event === "view") {
      if (!visitorHash) continue;
      const deduped = await sql<{ look_id: string }>`
        insert into look_piece_view_dedup (look_id, piece_id, day, visitor_hash)
        values (${input.lookId}, ${pieceId}, current_date, ${visitorHash})
        on conflict do nothing returning look_id
      `;
      if (!deduped[0]) continue;
    }
    if (input.event === "view") {
      await sql`
        insert into look_piece_daily_stats (look_id, piece_id, day, views)
        values (${input.lookId}, ${pieceId}, current_date, 1)
        on conflict (look_id, piece_id, day) do update set views = look_piece_daily_stats.views + 1
      `;
    } else if (input.event === "save") {
      await sql`
        insert into look_piece_daily_stats (look_id, piece_id, day, saves)
        values (${input.lookId}, ${pieceId}, current_date, 1)
        on conflict (look_id, piece_id, day) do update set saves = look_piece_daily_stats.saves + 1
      `;
    } else {
      await sql`
        insert into look_piece_daily_stats (look_id, piece_id, day, clicks)
        values (${input.lookId}, ${pieceId}, current_date, 1)
        on conflict (look_id, piece_id, day) do update set clicks = look_piece_daily_stats.clicks + 1
      `;
    }
    recorded += 1;
  }
  return recorded;
}

export async function readOwnedPieceStats(sql: Sql, userId: string) {
  return sql<{
    look_id: string;
    title: string;
    piece_id: string;
    piece_name: string;
    day: string;
    views: number;
    saves: number;
    clicks: number;
  }>`
    select s.look_id, l.title, s.piece_id,
      coalesce(nullif(piece.value->>'name', ''), 'Piece') as piece_name,
      s.day::text as day, s.views, s.saves, s.clicks
    from look_piece_daily_stats s
    join looks l on l.id = s.look_id and l.user_id = ${userId} and l.published = true
    left join lateral jsonb_array_elements(l.tags_json::jsonb) as piece(value) on piece.value->>'id' = s.piece_id
    order by s.day desc, l.title, piece_name
    limit 500
  `;
}

export function validPieceEventInput(input: unknown): input is {
  lookId: string;
  pieceIds: string[];
  event: PieceEvent;
  visitorId?: string;
} {
  if (!input || typeof input !== "object") return false;
  const value = input as Record<string, unknown>;
  if (typeof value.lookId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(value.lookId)) return false;
  if (!Array.isArray(value.pieceIds) || value.pieceIds.length > 100) return false;
  if (!value.pieceIds.every((id) => typeof id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(id))) return false;
  if (value.event !== "view" && value.event !== "save" && value.event !== "click") return false;
  return value.event !== "view" || value.visitorId === undefined ||
    (typeof value.visitorId === "string" && /^[a-f0-9-]{36}$/i.test(value.visitorId));
}

