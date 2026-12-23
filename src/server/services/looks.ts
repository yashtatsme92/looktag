import { loadHomeLooks } from "../../lib/home/load-home.ts";
import { isLabelUserId } from "../../lib/labels/model.ts";
import type { Sql } from "../../lib/db.ts";
import { withSpan } from "../../lib/observability/instrument.ts";
import { EDITORIAL_USER_ID } from "../../lib/looks/types.ts";
import { rankScore, type CreatorRank } from "../../lib/looks/rank.ts";
import { readPublicSettings } from "../../lib/looks/public-read.ts";
import { lookResponseSchema } from "../../lib/looks/api-contract.ts";
import { encodeLookCursor, type LookCursor } from "../../lib/looks/look-cursor.ts";
import { parseLook, type LookRow } from "../../lib/looks/looks-shared.ts";
import { filterPublicLooks, isPublicDemoLook, seedContentSqlClauses } from "../../lib/looks/seed-content.ts";
import { creatorCounts } from "./follows.ts";

const LOOK_PAGE_COLUMNS =
  "l.id, l.user_id, l.title, l.caption, l.creator_name, p.handle as creator_handle, l.image_src, l.image_variants_json, l.moods_json, l.tags_json, l.created_at, l.updated_at, l.collection_id, l.crop_json, l.credit_text, l.gallery_json";

/** Published feed. Reads only. Never seeds. */
export async function readPublicLookList(sql: Sql, viewerUserId?: string | null) {
  return withSpan("looktag.looks.list", async (span) => {
    const page = await loadHomeLooks(sql, viewerUserId);
    span.setAttribute("looktag.looks.count", page.looks.length);
    span.setAttribute("looktag.seed-content.enabled", page.seedContentEnabled);
    return page.looks;
  });
}

async function queryLookPage(
  sql: Sql,
  input: {
    labelsEnabled: boolean;
    seedContentEnabled: boolean;
    limit: number;
    cursor: LookCursor | null;
    viewerUserId?: string | null;
  },
): Promise<LookRow[]> {
  const params: unknown[] = [];
  const clauses = ["l.published = true"];
  if (!input.labelsEnabled) clauses.push("l.user_id not in (select id from fashion_labels)");
  if (!input.seedContentEnabled) clauses.push(...seedContentSqlClauses("l"));
  if (input.viewerUserId) {
    params.push(input.viewerUserId);
    clauses.push(
      `l.user_id not in (select blocked_user_id from user_blocks where blocker_user_id = $${params.length})`,
    );
  }

  if (input.cursor) {
    params.push(input.cursor.createdAt, input.cursor.id);
    const createdAtIdx = params.length - 1;
    const idIdx = params.length;
    clauses.push(`(l.created_at < $${createdAtIdx} or (l.created_at = $${createdAtIdx} and l.id < $${idIdx}))`);
  }
  params.push(input.limit);
  const text = `select ${LOOK_PAGE_COLUMNS}
    from looks l left join profiles p on p.user_id = l.user_id
    where ${clauses.join(" and ")}
    order by l.created_at desc, l.id desc
    limit $${params.length}`;
  return sql.query<LookRow>(text, params);
}

/**
 * One keyset page of the public feed.
 * Order matches the feed (`created_at` desc) with `id` desc as the tiebreaker.
 * Rows that fail the response contract are omitted and the cursor moves past them.
 */
export async function readPublicLookPage(
  sql: Sql,
  input: { limit: number; cursor: LookCursor | null; viewerUserId?: string | null },
) {
  return withSpan("looktag.looks.page", async (span) => {
    const settings = await readPublicSettings(sql);
    const items: Array<ReturnType<typeof lookResponseSchema.parse>> = [];
    let after = input.cursor;
    let nextCursor: string | null = null;
    let guard = 0;
    while (items.length < input.limit) {
      guard += 1;
      if (guard > 1000) break;
      const need = input.limit - items.length;
      const batch = await queryLookPage(sql, {
        labelsEnabled: settings.labelsEnabled,
        seedContentEnabled: settings.seedContentEnabled,
        limit: need + 1,
        cursor: after,
        viewerUserId: input.viewerUserId,
      });
      if (batch.length === 0) {
        nextCursor = null;
        break;
      }
      const hasMore = batch.length > need;
      const window = hasMore ? batch.slice(0, need) : batch;
      for (const row of window) {
        const parsed = lookResponseSchema.safeParse(parseLook(row));
        if (parsed.success) items.push(parsed.data);
        else {
          console.warn(
            "[api/v1/looks] skipping look that does not match response contract",
            parsed.error.issues.map(({ path, code }) => ({ path, code })),
          );
        }
      }
      const last = window[window.length - 1];
      if (!last || !hasMore) {
        nextCursor = null;
        break;
      }
      const position = { createdAt: Number(last.created_at), id: last.id };
      nextCursor = encodeLookCursor(position);
      if (items.length >= input.limit) break;
      after = position;
    }
    span.setAttribute("looktag.looks.count", items.length);
    span.setAttribute("looktag.looks.limit", input.limit);
    return { items, nextCursor };
  });
}

/** One published look. Reads only. Never seeds. */
export async function readLookById(sql: Sql, id: string) {
  return withSpan(
    "looktag.looks.get",
    async (span) => {
      span.setAttribute("looktag.look.id", id);
      const rows = await sql<LookRow>`
        select l.id, l.user_id, l.title, l.caption, l.creator_name, p.handle as creator_handle, l.image_src, l.image_variants_json, l.moods_json, l.tags_json,
               l.created_at, l.updated_at, l.collection_id, l.crop_json, l.credit_text, l.gallery_json
        from looks l left join profiles p on p.user_id = l.user_id
        where l.id = ${id} and l.published = true
        limit 1
      `;
      const look = rows[0] ? parseLook(rows[0]) : null;
      if (look) {
        const settings = await readPublicSettings(sql);
        if (isLabelUserId(look.userId) && !settings.labelsEnabled) {
          span.setAttribute("looktag.look.found", false);
          return null;
        }
        if (!settings.seedContentEnabled && isPublicDemoLook(look)) {
          span.setAttribute("looktag.look.found", false);
          return null;
        }
      }
      span.setAttribute("looktag.look.found", Boolean(look));
      if (look?.collectionId) span.setAttribute("looktag.look.collection", look.collectionId);
      return look;
    },
    { attributes: { "rpc.method": "getLookById" } },
  );
}

/** Ranked creators. Reads only. Never seeds. */
export async function readRankedCreators(sql: Sql, viewerUserId?: string | null) {
  return withSpan("looktag.rank.list", async (span) => {
    const settings = await readPublicSettings(sql);
    const viewer = viewerUserId?.trim() || null;
    const rows = viewer
      ? await sql<{
          user_id: string;
          display_name: string;
          handle: string;
          looks: number;
          pins: number;
          compared: number;
        }>`
      select
        p.user_id,
        p.display_name,
        p.handle,
        count(*)::int as looks,
        coalesce(sum(l.pin_count), 0)::int as pins,
        coalesce(sum(l.compared_count), 0)::int as compared
      from looks l
      join profiles p on p.user_id = l.user_id
      where l.published = true
        and l.user_id <> ${EDITORIAL_USER_ID}
        and l.user_id not like 'seed-%'
        and l.user_id not in (select id from fashion_labels)
        and l.user_id not in (select blocked_user_id from user_blocks where blocker_user_id = ${viewer})
      group by p.user_id, p.display_name, p.handle
      order by (count(*) * ${settings.scoreLook} + coalesce(sum(l.pin_count), 0) * ${settings.scorePin} + coalesce(sum(l.compared_count), 0) * ${settings.scoreCompared}) desc,
        count(*) desc,
        p.display_name asc
    `
      : await sql<{
      user_id: string;
      display_name: string;
      handle: string;
      looks: number;
      pins: number;
      compared: number;
    }>`
      select
        p.user_id,
        p.display_name,
        p.handle,
        count(*)::int as looks,
        coalesce(sum(l.pin_count), 0)::int as pins,
        coalesce(sum(l.compared_count), 0)::int as compared
      from looks l
      join profiles p on p.user_id = l.user_id
      where l.published = true
        and l.user_id <> ${EDITORIAL_USER_ID}
        and l.user_id not like 'seed-%'
        and l.user_id not in (select id from fashion_labels)
        and l.id not like 'seed-%'
        and l.id not like 'house-%'
      group by p.user_id, p.display_name, p.handle
      order by (count(*) * ${settings.scoreLook} + coalesce(sum(l.pin_count), 0) * ${settings.scorePin} + coalesce(sum(l.compared_count), 0) * ${settings.scoreCompared}) desc,
        count(*) desc,
        p.display_name asc
    `;
    span.setAttribute("looktag.rank.count", rows.length);
    const counts = await creatorCounts(sql, rows.map((row) => row.user_id));
    return rows.map((row) => {
      const looks = Number(row.looks);
      const pins = Number(row.pins);
      const compared = Number(row.compared);
      const ranked: CreatorRank = {
        userId: row.user_id,
        displayName: row.display_name,
        handle: row.handle,
        looks,
        pins,
        compared,
        score: rankScore(looks, pins, compared, {
          look: settings.scoreLook,
          pin: settings.scorePin,
          compared: settings.scoreCompared,
        }),
      };
      return { ...ranked, ...(counts.get(row.user_id) ?? { lookCount: 0, followerCount: 0 }) };
    });
  });
}
