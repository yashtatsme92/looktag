import type { Sql } from "../../lib/db.ts";
import { parseHandle } from "../../lib/looks/handle.ts";
import { creatorPayload } from "../../lib/looks/looks-shared.ts";
import { readPublicSettings } from "../../lib/looks/public-read.ts";
import { filterPublicLooks, isHiddenSeedCreator } from "../../lib/looks/seed-content.ts";
import { lookImageSrc } from "../../lib/og/creator-card.server.ts";
import type { CreatorOgRecord } from "./og-creator.ts";

export async function readPublicCreatorOg(sql: Sql, rawHandle: string): Promise<CreatorOgRecord | null> {
  let decoded = rawHandle;
  try {
    decoded = decodeURIComponent(rawHandle);
  } catch {
    decoded = rawHandle;
  }
  const handle = decoded.replace(/\.png$/i, "").trim().replace(/^@/, "").toLowerCase();
  if (!handle) return null;
  const parsed = parseHandle(handle);
  const lookup = parsed.ok ? parsed.value : handle;
  const rows = await sql<{ user_id: string }>`
    select p.user_id from profiles p
    where lower(p.handle) = ${lookup} and p.disabled = false and p.user_id not in (select id from fashion_labels)
    union all
    select p.user_id from username_redirects r
    join profiles p on p.user_id = r.user_id
    where r.old_handle = ${lookup} and (r.expires_at is null or r.expires_at > now())
      and p.disabled = false and p.user_id not in (select id from fashion_labels)
      and not exists (
        select 1 from profiles current_profile
        where lower(current_profile.handle) = ${lookup}
          and current_profile.user_id not in (select id from fashion_labels)
      )
    limit 1
  `;
  if (!rows[0]) return null;
  const settings = await readPublicSettings(sql);
  if (!settings.seedContentEnabled && isHiddenSeedCreator(rows[0].user_id)) return null;
  const profile = await creatorPayload(sql, rows[0].user_id, {
    look: settings.scoreLook,
    pin: settings.scorePin,
    compared: settings.scoreCompared,
  });
  if (!profile) return null;
  if (!settings.seedContentEnabled && isHiddenSeedCreator(profile.creator.userId, profile.creator.handle)) return null;
  const looks = filterPublicLooks(profile.looks, settings.seedContentEnabled);
  return {
    displayName: profile.creator.displayName,
    handle: profile.creator.handle,
    lookCount: looks.length,
    looks: looks.map((look) => ({ imageSrc: lookImageSrc(look) })),
  };
}
