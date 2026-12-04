import { loadHomeLooks } from "../../lib/home/load-home.ts";
import { isLabelUserId } from "../../lib/labels/model.ts";
import type { Sql } from "../../lib/db.ts";
import { withSpan } from "../../lib/observability/instrument.ts";
import { EDITORIAL_USER_ID } from "../../lib/looks/types.ts";
import { rankScore, type CreatorRank } from "../../lib/looks/rank.ts";
import { readPublicSettings } from "../../lib/looks/public-read.ts";
import { parseLook, type LookRow } from "../../lib/looks/looks-shared.ts";

/** Published feed. Reads only. Never seeds. */
export async function readPublicLookList(sql: Sql) {
  return withSpan("looktag.looks.list", async (span) => {
    const page = await loadHomeLooks(sql);
    span.setAttribute("looktag.looks.count", page.looks.length);
    return page.looks;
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
               l.created_at, l.updated_at, l.collection_id, l.crop_json
        from looks l left join profiles p on p.user_id = l.user_id
        where l.id = ${id} and l.published = true
        limit 1
      `;
      const look = rows[0] ? parseLook(rows[0]) : null;
      if (look && isLabelUserId(look.userId)) {
        const settings = await readPublicSettings(sql);
        if (!settings.labelsEnabled) return null;
      }
      span.setAttribute("looktag.look.found", Boolean(look));
      if (look?.collectionId) span.setAttribute("looktag.look.collection", look.collectionId);
      return look;
    },
    { attributes: { "rpc.method": "getLookById" } },
  );
}

/** Ranked creators. Reads only. Never seeds. */
export async function readRankedCreators(sql: Sql) {
  return withSpan("looktag.rank.list", async (span) => {
    const settings = await readPublicSettings(sql);
    const rows = await sql<{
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
      group by p.user_id, p.display_name, p.handle
      order by (count(*) * ${settings.scoreLook} + coalesce(sum(l.pin_count), 0) * ${settings.scorePin} + coalesce(sum(l.compared_count), 0) * ${settings.scoreCompared}) desc,
        count(*) desc,
        p.display_name asc
    `;
    span.setAttribute("looktag.rank.count", rows.length);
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
      return ranked;
    });
  });
}
