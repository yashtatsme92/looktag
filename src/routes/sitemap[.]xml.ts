import { createFileRoute } from "@tanstack/react-router";
import { listFashionCollections, listFashionLabels, listFashionStyles } from "@/lib/labels/api";
import { collectionPath } from "@/lib/labels/model";
import { listPublicLooks } from "@/lib/looks/api";
import { listPublicCreatorHandles } from "@/lib/looks/looks-read";
import { withSpan } from "@/lib/observability/instrument";
import { absoluteUrl, canonicalOrigin } from "@/lib/share-meta";

function urlEntry(loc: string, changefreq: string) {
  return `<url><loc>${loc}</loc><changefreq>${changefreq}</changefreq></url>`;
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const xml = await withSpan("looktag.sitemap", async (span) => {
          const origin = canonicalOrigin(request);
          const [looks, labels, collections, styles, creators] = await Promise.all([
            listPublicLooks(),
            listFashionLabels(),
            listFashionCollections(),
            listFashionStyles(),
            listPublicCreatorHandles(),
          ]);
          span.setAttribute("looktag.sitemap.looks", looks.length);
          span.setAttribute("looktag.sitemap.houses", labels.length);
          span.setAttribute("looktag.sitemap.collections", collections.length);
          span.setAttribute("looktag.sitemap.styles", styles.length);
          span.setAttribute("looktag.share.anonymous", true);
          const legal = ["/privacy", "/terms", "/impressum", "/about", "/account-deletion"];
          const urls = [
            urlEntry(absoluteUrl("/", origin), "daily"),
            urlEntry(absoluteUrl("/houses", origin), "daily"),
            urlEntry(absoluteUrl("/rank", origin), "daily"),
            ...legal.map((path) => urlEntry(absoluteUrl(path, origin), "monthly")),
            ...looks.map((look) => urlEntry(absoluteUrl(`/looks/${look.id}`, origin), "weekly")),
            ...creators.map((handle) => urlEntry(absoluteUrl(`/@${encodeURIComponent(handle)}`, origin), "weekly")),
            ...labels.map((label) => urlEntry(absoluteUrl(`/houses/${label.id}`, origin), "weekly")),
            ...collections.map((collection) =>
              urlEntry(absoluteUrl(collectionPath(collection.labelId, collection), origin), "weekly"),
            ),
            ...styles.flatMap((style) => {
              if (!style.collectionSlug) return [];
              return [
                urlEntry(
                  absoluteUrl(`/houses/${style.labelId}/${style.collectionSlug}/${style.id}`, origin),
                  "weekly",
                ),
              ];
            }),
          ];
          return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>`;
        });
        return new Response(xml, {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=300",
          },
        });
      },
    },
  },
});
