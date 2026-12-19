import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/v1/counts/$kind/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { getSql } = await import("@/lib/db");
        const { handlePublicCounts } = await import("@/server/http/public-counts");
        return handlePublicCounts(await getSql(), params.kind, params.id, false);
      },
    },
  },
});
