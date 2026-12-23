import { createFileRoute } from "@tanstack/react-router";
import { isSameSiteAllowed } from "@/lib/auth/same-site";

export const Route = createFileRoute("/api/v1/me/insights")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isSameSiteAllowed(request.headers, request.method)) {
          return new Response(JSON.stringify({ error: "Forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }
        const { readRequestUser } = await import("@/server/services/profiles");
        const { getSql } = await import("@/lib/db");
        const { handleInsights, readCreatorInsights } = await import("@/server/services/shop-clicks");
        return handleInsights(request, {
          readUser: async (req) => readRequestUser(req),
          read: async (userId) => readCreatorInsights(await getSql(), userId),
        });
      },
    },
  },
});
