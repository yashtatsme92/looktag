import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/v1/admin/reports/$id")({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        const { handlePatchAdminReport } = await import("@/server/http/ugc");
        return handlePatchAdminReport(request, params.id);
      },
    },
  },
});
