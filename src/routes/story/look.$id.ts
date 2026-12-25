import { createFileRoute } from "@tanstack/react-router";

/** Public URL is `/story/look/<id>.png`. `$id` captures the `.png` suffix. */
export const Route = createFileRoute("/story/look/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { handleStoryLook, storyPngStem, storySuffixMiss } = await import("@/server/http/story-card");
        const id = storyPngStem(params.id);
        if (!id) return storySuffixMiss();
        return handleStoryLook(request, id);
      },
    },
  },
});
