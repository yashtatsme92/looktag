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

## Looks and Houses
A look is one outfit photo. Pins on the photo name the pieces and open their product pages.
A House is a fashion label. Its page lists the lines, and each line links to its style pages.

- ${page("/")}: the look feed
- ${page("/houses")}: the Houses index
- Style pages are linked from each House and listed in ${page("/sitemap.xml")}

## Public pages
- ${page("/")}: the look feed
- ${page("/houses")}: fashion houses
- ${page("/rank")}: ranked creators
- ${page("/about")}: about
- ${page("/privacy")}: privacy
- ${page("/account-deletion")}: delete your account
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
