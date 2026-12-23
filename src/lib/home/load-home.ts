import type { Sql } from "@/lib/db";
import { loadPublicLooks } from "@/lib/looks/public-read";

/** Home loader payload. Reads only. */
export async function loadHomeLooks(sql: Sql, viewerUserId?: string | null) {
  return { looks: await loadPublicLooks(sql, viewerUserId) };
}
