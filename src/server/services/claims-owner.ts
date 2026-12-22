import { PublicError } from "../../lib/errors/public-error.ts";
import type { Sql } from "../../lib/providers/db/types.ts";
import { parseLook, type LookRow } from "../../lib/looks/looks-shared.ts";
import { assertUsernameReady } from "./username-gate.ts";

const OWNER_LOOK_COLUMNS =
  "id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json, created_at, updated_at, collection_id, crop_json, credit_text, gallery_json";

const OWNER_LOOK_JOIN_COLUMNS =
  "l.id, l.user_id, l.title, l.caption, l.creator_name, p.handle as creator_handle, l.image_src, l.image_variants_json, l.moods_json, l.tags_json, l.created_at, l.updated_at, l.collection_id, l.crop_json, l.credit_text, l.gallery_json";

type OwnedLookRow = LookRow & { published: boolean };

export async function readOwnedLooks(sql: Sql, userId: string) {
  const rows = await sql.query<OwnedLookRow>(
    `select ${OWNER_LOOK_JOIN_COLUMNS}, l.published
     from looks l left join profiles p on p.user_id = l.user_id
     where l.user_id = $1
     order by l.created_at desc, l.id desc`,
    [userId],
  );
  const unpublished = [];
  const published = [];
  for (const row of rows) {
    const look = parseLook(row);
    if (row.published) published.push(look);
    else unpublished.push(look);
  }
  return { unpublished, published };
}

export async function readOwnedUnpublishedLooks(sql: Sql, userId: string) {
  const rows = await sql.query<LookRow>(
    `select ${OWNER_LOOK_COLUMNS} from looks where user_id = $1 and published = false order by created_at desc`,
    [userId],
  );
  return rows.map(parseLook);
}

export async function readOwnedUnpublishedLook(sql: Sql, userId: string, lookId: string) {
  const rows = await sql.query<LookRow>(
    `select ${OWNER_LOOK_COLUMNS} from looks where user_id = $1 and id = $2 and published = false limit 1`,
    [userId, lookId],
  );
  return rows[0] ? parseLook(rows[0]) : null;
}

export async function publishOwnedLook(sql: Sql, userId: string, lookId: string) {
  await assertUsernameReady(sql, userId);
  const rows = await sql.query<LookRow>(
    `update looks set published = true, updated_at = $3
     where user_id = $1 and id = $2 and published = false
     returning ${OWNER_LOOK_COLUMNS}`,
    [userId, lookId, Date.now()],
  );
  if (rows[0]) return parseLook(rows[0]);
  const exists = await sql<{ id: string }>`
    select id from looks where id = ${lookId} and user_id = ${userId} and published = true limit 1
  `;
  if (exists[0]) throw new PublicError("This look is already published.");
  throw new PublicError("Look not found.", { status: 404 });
}

export async function unpublishOwnedLook(sql: Sql, userId: string, lookId: string) {
  const rows = await sql.query<LookRow>(
    `update looks set published = false, updated_at = $3
     where user_id = $1 and id = $2 and published = true
     returning ${OWNER_LOOK_COLUMNS}`,
    [userId, lookId, Date.now()],
  );
  if (rows[0]) return parseLook(rows[0]);
  const exists = await sql<{ user_id: string; published: boolean }>`
    select user_id, published from looks where id = ${lookId} limit 1
  `;
  if (!exists[0]) throw new PublicError("Look not found.", { status: 404 });
  if (exists[0].user_id !== userId) {
    throw new PublicError("You can only unpublish your own looks.", { status: 403 });
  }
  throw new PublicError("This look is already unpublished.");
}
