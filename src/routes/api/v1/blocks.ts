import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/v1/blocks")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { handleListBlocks } = await import("@/server/http/ugc");
        return handleListBlocks(request);
      },
      POST: async ({ request }) => {
        const { handleCreateBlock } = await import("@/server/http/ugc");
        return handleCreateBlock(request);
      },
    },
  },
});
