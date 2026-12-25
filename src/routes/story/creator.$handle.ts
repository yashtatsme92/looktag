import { createFileRoute } from "@tanstack/react-router";

/** Public URL is `/story/creator/<handle>.png`. `$handle` captures the `.png` suffix. */
export const Route = createFileRoute("/story/creator/$handle")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { handleStoryCreator, storyPngStem, storySuffixMiss } = await import("@/server/http/story-card");
        const handle = storyPngStem(params.handle);
        if (!handle) return storySuffixMiss();
        return handleStoryCreator(request, handle);
      },
    },
  },
});
