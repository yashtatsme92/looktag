import { accountIdSchema } from "../../lib/account/api-contract.ts";
import type { Sql } from "../../lib/db.ts";
import { readPublicSettings } from "../../lib/looks/public-read.ts";
import { creatorCounts, houseCounts } from "../services/follows.ts";

function json(body: unknown, status: number, cache: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": cache },
  });
}

/** Counts are independent of cookies and viewer identity. The fresh route bypasses shared caches. */
export async function handlePublicCounts(sql: Sql, kind: string, id: string, fresh: boolean) {
  if ((kind !== "creator" && kind !== "house") || !accountIdSchema.safeParse(id).success) {
    return json({ error: "Bad request" }, 400, "no-store");
  }
  try {
    if (kind === "creator") {
      const profiles = await sql<{ user_id: string }>`
        select user_id from profiles where user_id = ${id} and disabled = false
          and user_id not in (select id from fashion_labels)
      `;
      if (!profiles[0]) return json({ error: "Not found" }, 404, "no-store");
      const counts = (await creatorCounts(sql, [id])).get(id);
      if (!counts) return json({ error: "Not found" }, 404, "no-store");
      return json(counts, 200, fresh ? "no-store" : "public, max-age=60, s-maxage=60, must-revalidate");
    }
    if (!(await readPublicSettings(sql)).labelsEnabled) return json({ error: "Not found" }, 404, "no-store");
    const labels = await sql<{ id: string }>`
      select id from fashion_labels where id = ${id} and status = 'approved'
    `;
    if (!labels[0]) return json({ error: "Not found" }, 404, "no-store");
    const counts = (await houseCounts(sql, [id])).get(id);
    if (!counts) return json({ error: "Not found" }, 404, "no-store");
    return json(counts, 200, fresh ? "no-store" : "public, max-age=60, s-maxage=60, must-revalidate");
  } catch (error) {
    console.error("[api/v1/counts] request failed", error);
    return json({ error: "Internal server error" }, 500, "no-store");
  }
}
