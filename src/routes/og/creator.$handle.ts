import { createFileRoute } from "@tanstack/react-router";

/** Public URL is `/og/creator/<handle>.png`. `$handle` captures the `.png` suffix. */
export const Route = createFileRoute("/og/creator/$handle")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        if (!params.handle.toLowerCase().endsWith(".png")) {
          return new Response("Not found", {
            status: 404,
            headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
          });
        }
        const { handleCreatorOg } = await import("@/server/http/og-creator");
        return handleCreatorOg(request, params.handle);
      },
    },
  },
});
