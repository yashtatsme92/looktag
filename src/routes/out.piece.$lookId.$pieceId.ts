import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { requestClientIp } from "@/lib/auth/request-client-ip.server";
import { pieceEventLimiter } from "@/server/services/piece-event-rate-limit";
import { readPublicSettings } from "@/lib/looks/public-read";
import { isPublicDemoLook } from "@/lib/looks/seed-content";
import { handleShopOut, insertShopClick, loadPublishedLook } from "@/server/services/shop-clicks";

/** Outbound Shop redirect: the destination always comes from the stored piece, never the query. */
export const Route = createFileRoute("/out/piece/$lookId/$pieceId")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        handleShopOut(request, params, {
          loadLook: async (lookId) => {
            const sql = await getSql();
            const look = await loadPublishedLook(sql, lookId);
            // Seed/demo looks stay unreachable while the seed content flag is off.
            if (look && isPublicDemoLook({ id: lookId, userId: look.user_id })) {
              const settings = await readPublicSettings(sql);
              if (!settings.seedContentEnabled) return null;
            }
            return look;
          },
          recordClick: async (row) => insertShopClick(await getSql(), row),
          allowRecord: () => pieceEventLimiter.allow(requestClientIp() ?? "unknown"),
        }),
    },
  },
});
