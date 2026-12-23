import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { readCreator } from "@/server/services/profiles";
import { readLookById, readPublicLookList, readRankedCreators } from "@/server/services/looks";
import { creatorPayload } from "./looks-shared";
import { readPublicSettings } from "./public-read";
import {
  filterPublicLooks,
  isHiddenSeedCreator,
  seedContentSqlClauses,
  seedCreatorSqlClauses,
} from "./seed-content";

export const listPublicLooks = createServerFn({ method: "GET" }).handler(async () => {
  const { getSessionUser } = await import("@/lib/auth/verify.server");
  const viewer = await getSessionUser();
  return readPublicLookList(await getSql(), viewer?.id ?? null);
});

export const loadHomeFeed = createServerFn({ method: "GET" }).handler(async () => {
  const { loadHomeLooks } = await import("@/lib/home/load-home");
  const { getSessionUser } = await import("@/lib/auth/verify.server");
  const viewer = await getSessionUser();
  return loadHomeLooks(await getSql(), viewer?.id ?? null);
});

export const getLookById = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => readLookById(await getSql(), id));

export const listRankedCreators = createServerFn({ method: "GET" }).handler(async () => {
  const { getSessionUser } = await import("@/lib/auth/verify.server");
  const viewer = await getSessionUser();
  return readRankedCreators(await getSql(), viewer?.id ?? null);
});

export const getCreator = createServerFn({ method: "GET" })
  .validator((userId: string) => userId)
  .handler(async ({ data: userId }) => readCreator(await getSql(), userId));

export const getPublicCreator = createServerFn({ method: "GET" })
    .validator((input: { username?: string; userId?: string }) => input)
    .handler(async ({ data }) => {
      const sql = await getSql();
      const { getSessionUser } = await import("@/lib/auth/verify.server");
      const viewer = await getSessionUser();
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
      const settings = await readPublicSettings(sql);
      if (!settings.seedContentEnabled && isHiddenSeedCreator(rows[0].user_id, username)) return null;
      const profile = await creatorPayload(sql, rows[0].user_id, {
        look: settings.scoreLook, pin: settings.scorePin, compared: settings.scoreCompared,
      }, viewer?.id ?? null);
      if (!profile) return null;
      if (!settings.seedContentEnabled && isHiddenSeedCreator(profile.creator.userId, profile.creator.handle)) {
        return null;
      }
      const users = await sql<{ image: string | null }>`select image from "user" where id = ${rows[0].user_id} limit 1`;
      return {
        ...profile,
        looks: filterPublicLooks(profile.looks, settings.seedContentEnabled),
        avatar: users[0]?.image ?? "",
      };
    });

export const listPublicCreatorHandles = createServerFn({ method: "GET" }).handler(async () => {
    const sql = await getSql();
    const settings = await readPublicSettings(sql);
    const clauses = [
      "p.disabled = false",
      "p.user_id not in (select id from fashion_labels)",
    ];
    if (!settings.seedContentEnabled) {
      clauses.push(...seedCreatorSqlClauses("p"));
      clauses.push(...seedContentSqlClauses("l"));
    }
    const rows = await sql.query<{ handle: string }>(
      `select distinct p.handle from profiles p
       join looks l on l.user_id = p.user_id and l.published = true
       where ${clauses.join(" and ")}
       order by p.handle`,
    );
    return rows.map((row) => row.handle);
});
