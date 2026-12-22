import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/v1/looks/$id/gallery")({
  server: {
    handlers: {
      PUT: async ({ request, params }) => {
        const { handlePutLookGallery } = await import("@/server/http/looks-write");
        return handlePutLookGallery(request, params.id);
      },
    },
  },
});
