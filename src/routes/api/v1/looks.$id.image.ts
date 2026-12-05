import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/v1/looks/$id/image")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const { handleUploadLookImage } = await import("@/server/http/looks-write");
        return handleUploadLookImage(request, params.id);
      },
    },
  },
});
