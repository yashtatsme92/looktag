import { createFileRoute } from "@tanstack/react-router";
import { robotsTxt } from "@/lib/geo/robots";
import { canonicalOrigin } from "@/lib/share-meta";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const body = robotsTxt(canonicalOrigin(request));
        return new Response(body, {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
