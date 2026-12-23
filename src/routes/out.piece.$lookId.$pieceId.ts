import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { requestClientIp } from "@/lib/auth/request-client-ip.server";
import { pieceEventLimiter } from "@/server/services/piece-event-rate-limit";
import { handleShopOut, insertShopClick, loadPublishedLook } from "@/server/services/shop-clicks";

/** Outbound Shop redirect: the destination always comes from the stored piece, never the query. */
export const Route = createFileRoute("/out/piece/$lookId/$pieceId")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        handleShopOut(request, params, {
          loadLook: async (lookId) => loadPublishedLook(await getSql(), lookId),
          recordClick: async (row) => insertShopClick(await getSql(), row),
          allowRecord: () => pieceEventLimiter.allow(requestClientIp() ?? "unknown"),
        }),
    },
  },
});
