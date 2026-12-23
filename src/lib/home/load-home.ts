import type { Sql } from "@/lib/db";
import { loadPublicLooks, readPublicSettings } from "@/lib/looks/public-read";

/** Home loader payload. Reads only. */
export async function loadHomeLooks(sql: Sql, viewerUserId?: string | null) {
  const settings = await readPublicSettings(sql);
  return {
    looks: await loadPublicLooks(sql, viewerUserId),
    seedContentEnabled: settings.seedContentEnabled === true,
  };
}
