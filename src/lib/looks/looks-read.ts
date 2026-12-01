import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { withSpan } from "@/lib/observability/instrument";
import { EDITORIAL_USER_ID } from "./types";
import { lookStats, rankScore, type CreatorRank } from "./rank";
import { isLabelUserId } from "@/lib/labels/model";
import { readSettings } from "@/lib/settings/store.server";
import { backfillLookCrops } from "../../../scripts/backfill-look-crops.mjs";
import {
  type LookRow,
  parseLook,
  seedCatalog,
  creatorPayload,
} from "./looks-shared";
import { requestPhotoMigrationEnabled } from "./image-variants";

const cropsBackfilled = new WeakSet<object>();
let photoMigration: Promise<void> | null = null;

async function maybeMigratePhotos(sql: Awaited<ReturnType<typeof getSql>>) {
  if (!requestPhotoMigrationEnabled(process.env)) {
    if (process.env.MIGRATE_LOOK_PHOTOS === "1") {
      console.error(
        "[photos] MIGRATE_LOOK_PHOTOS is ignored when NODE_ENV=production. Run scripts/migrate-look-photos.mjs --apply instead.",
      );
    }
    return;
  }
  photoMigration ??= import("./migrate-photos.server").then(({ migrateLookPhotos }) =>
    migrateLookPhotos(sql).then(() => undefined),
  );
  await photoMigration;
}

async function seedAndBackfillLooks(sql: Awaited<ReturnType<typeof getSql>>) {
  await seedCatalog(sql);
  if (!cropsBackfilled.has(sql)) {
    await backfillLookCrops(sql);
    cropsBackfilled.add(sql);
  }
  await maybeMigratePhotos(sql);
}

export const listPublicLooks = createServerFn({ method: "GET" }).handler(async () => {
  return withSpan("looktag.looks.list", async (span) => {
    const sql = await getSql();
    await withSpan("looktag.looks.seed", async () => {
      await seedAndBackfillLooks(sql);
    });
    const settings = await withSpan("looktag.settings.read", async () => readSettings());
    const rows = settings.labelsEnabled
      ? await sql<LookRow>`
          select l.id, l.user_id, l.title, l.caption, l.creator_name, p.handle as creator_handle, l.image_src, l.image_variants_json, l.moods_json, l.tags_json,
                 l.created_at, l.updated_at, l.collection_id, l.crop_json
          from looks l left join profiles p on p.user_id = l.user_id
          where l.published = true
          order by l.created_at desc
        `
      : await sql<LookRow>`
          select l.id, l.user_id, l.title, l.caption, l.creator_name, p.handle as creator_handle, l.image_src, l.image_variants_json, l.moods_json, l.tags_json,
                 l.created_at, l.updated_at, l.collection_id, l.crop_json
          from looks l left join profiles p on p.user_id = l.user_id
          where l.published = true
            and l.user_id not in (select id from fashion_labels)
          order by l.created_at desc
        `;
    span.setAttribute("looktag.looks.count", rows.length);
    return rows.map(parseLook);
  });
});

export const getLookById = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    return withSpan(
      "looktag.looks.get",
      async (span) => {
        span.setAttribute("looktag.look.id", id);
        const sql = await getSql();
        await withSpan("looktag.looks.seed", async () => {
          await seedAndBackfillLooks(sql);
        });
        const rows = await sql<LookRow>`
          select l.id, l.user_id, l.title, l.caption, l.creator_name, p.handle as creator_handle, l.image_src, l.image_variants_json, l.moods_json, l.tags_json,
                 l.created_at, l.updated_at, l.collection_id, l.crop_json
          from looks l left join profiles p on p.user_id = l.user_id
          where l.id = ${id} and l.published = true
          limit 1
        `;
        const look = rows[0] ? parseLook(rows[0]) : null;
        if (look && isLabelUserId(look.userId)) {
          const settings = await readSettings();
          if (!settings.labelsEnabled) return null;
        }
        span.setAttribute("looktag.look.found", Boolean(look));
        if (look?.collectionId) span.setAttribute("looktag.look.collection", look.collectionId);
        return look;
      },
      { attributes: { "rpc.method": "getLookById" } },
    );
  });

export const listRankedCreators = createServerFn({ method: "GET" }).handler(async () => {
  return withSpan("looktag.rank.list", async (span) => {
    const sql = await getSql();
    await seedAndBackfillLooks(sql);
    const settings = await readSettings();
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
});

export const getCreator = createServerFn({ method: "GET" })
  .validator((userId: string) => userId)
  .handler(async ({ data: userId }) => {
    const sql = await getSql();
    await seedAndBackfillLooks(sql);
    const settings = await readSettings();
    if (isLabelUserId(userId) && !settings.labelsEnabled) return null;
    return creatorPayload(sql, userId, {
      look: settings.scoreLook,
      pin: settings.scorePin,
      compared: settings.scoreCompared,
    });
  });

export const getPublicCreator = createServerFn({ method: "GET" })
    .validator((input: { username?: string; userId?: string }) => input)
    .handler(async ({ data }) => {
      const sql = await getSql();
      await seedAndBackfillLooks(sql);
      const username = (data.username ?? "").toLowerCase();
      const rows = data.userId
        ? await sql<{ user_id: string }>`select user_id from profiles where user_id = ${data.userId} and disabled = false and user_id not in (select id from fashion_labels) limit 1`
        : await sql<{ user_id: string }>`
            select p.user_id from profiles p
            where lower(p.handle) = ${username} and p.disabled = false and p.user_id not in (select id from fashion_labels)
            union all
            select p.user_id from username_redirects r
            join profiles p on p.user_id = r.user_id
            where r.old_handle = ${username} and (r.expires_at is null or r.expires_at > now())
              and p.disabled = false and p.user_id not in (select id from fashion_labels)
              and not exists (
                select 1 from profiles current_profile
                where lower(current_profile.handle) = ${username}
                  and current_profile.user_id not in (select id from fashion_labels)
              )
            limit 1
          `;
      if (!rows[0]) return null;
      const settings = await readSettings();
      const profile = await creatorPayload(sql, rows[0].user_id, {
        look: settings.scoreLook, pin: settings.scorePin, compared: settings.scoreCompared,
      });
      if (!profile) return null;
      const users = await sql<{ image: string | null }>`select image from "user" where id = ${rows[0].user_id} limit 1`;
      return { ...profile, avatar: users[0]?.image ?? "" };
    });

export const listPublicCreatorHandles = createServerFn({ method: "GET" }).handler(async () => {
    const sql = await getSql();
    await seedAndBackfillLooks(sql);
    const rows = await sql<{ handle: string }>`
      select distinct p.handle from profiles p
      join looks l on l.user_id = p.user_id and l.published = true
      where p.disabled = false and p.user_id not in (select id from fashion_labels)
      order by p.handle
    `;
    return rows.map((row) => row.handle);
});
