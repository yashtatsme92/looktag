import { slugHandle } from "./handle.ts";
import { EDITORIAL_USER_ID } from "./types.ts";
import type { Sql } from "../providers/db/types.ts";
import { updatePairs } from "../db/batch.ts";

/** Stable id for a seeded creator. The same name always maps to the same record. */
export function seededCreatorId(name: string): string {
  const slug = slugHandle(name, 40) || "creator";
  return `seed-${slug}`;
}

export function seededCreatorHandle(name: string): string {
  const slug = slugHandle(name, 24);
  return slug.length >= 2 ? slug : "creator";
}

type SeededLookLink = { id: string; userId: string; creator: string };

const seededCreatorsDone = new WeakSet<Sql>();

/** Insert-if-missing profiles, and point existing editorial seed rows at their creator. */
export async function ensureSeededCreators(sql: Sql, looks: readonly SeededLookLink[]): Promise<void> {
  if (seededCreatorsDone.has(sql)) return;
  const creators = new Map<string, string>();
  const links: Array<readonly [string, string]> = [];
  for (const look of looks) {
    const name = look.creator.trim() || "Creator";
    creators.set(look.userId, name);
    links.push([look.id, look.userId]);
  }
  await updatePairs(sql, "looks", "id", "user_id", links, {
    andSql: "t.user_id = $1::text",
    andParams: [EDITORIAL_USER_ID],
  });
  creators.set(EDITORIAL_USER_ID, "Editorial");
  for (const [userId, name] of creators) {
    const existing = await sql<{ user_id: string }>`
      select user_id from profiles where user_id = ${userId} limit 1
    `;
    if (existing[0]) continue;
    const handle = seededCreatorHandle(name);
    await sql`
      select username_save_seed_profile(${userId}, ${name}, ${handle})
    `;
    // "editorial" is a reserved word, so a fresh seed lands on a default handle.
    // Keep /@editorial working the same way the 0019 migration path does.
    if (userId === EDITORIAL_USER_ID) {
      await sql`
        insert into username_redirects (old_handle, user_id, expires_at)
        select 'editorial', ${userId}, null
        where not exists (select 1 from profiles where user_id = ${userId} and handle = 'editorial')
        on conflict (old_handle) do nothing
      `;
    }
  }
  seededCreatorsDone.add(sql);
}