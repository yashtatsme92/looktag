import { slugHandle } from "./handle.ts";
import { EDITORIAL_USER_ID } from "./types.ts";
import type { Sql } from "../providers/db/types.ts";
import { insertValues, updatePairs } from "../db/batch.ts";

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
  const profiles = [...creators].map(([userId, name]) => [
    userId,
    name,
    userId === EDITORIAL_USER_ID ? "editorial" : seededCreatorHandle(name),
  ]);
  await insertValues(
    sql,
    "profiles",
    ["user_id", "display_name", "handle"],
    profiles,
    "on conflict (user_id) do nothing",
    ["text", "text", "text"],
  );
  seededCreatorsDone.add(sql);
}