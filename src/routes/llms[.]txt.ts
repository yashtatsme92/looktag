import { createFileRoute } from "@tanstack/react-router";
import { absoluteUrl, canonicalOrigin } from "@/lib/share-meta";

export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const origin = canonicalOrigin(request);
        const page = (path: string) => absoluteUrl(path, origin);
        const body = `# Looktag

Looktag publishes shoppable looks. A look is a photo with pins that open product pages.

## Public pages
- ${page("/")}: the look feed
- ${page("/houses")}: fashion houses
- ${page("/rank")}: ranked creators
- ${page("/about")}: about
- ${page("/privacy")}: privacy
- ${page("/terms")}: terms
- ${page("/impressum")}: impressum

## Sitemap
${page("/sitemap.xml")}
`;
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
