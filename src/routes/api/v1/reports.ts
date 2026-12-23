import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/v1/reports")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleCreateReport } = await import("@/server/http/ugc");
        return handleCreateReport(request);
      },
    },
  },
});
