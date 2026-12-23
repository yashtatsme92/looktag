import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/v1/blocks/$userId")({
  server: {
    handlers: {
      DELETE: async ({ request, params }) => {
        const { handleDeleteBlock } = await import("@/server/http/ugc");
        return handleDeleteBlock(request, params.userId);
      },
    },
  },
});
