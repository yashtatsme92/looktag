import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/v1/admin/reports")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { handleListAdminReports } = await import("@/server/http/ugc");
        return handleListAdminReports(request);
      },
    },
  },
});
