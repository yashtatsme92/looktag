import type { FashionCollection, FashionLabel } from "./labels/model.ts";
import type { Look, ProductTag } from "./looks/types.ts";
import type { CreatorProfile } from "./looks/looks-shared";
import { describeHouse, describeLook } from "./geo/describe.ts";
import { isSharePath } from "./pwa/boot.ts";
import { isCreatorHandlePath } from "./looks/handle.ts";
import { serializeJsonLd } from "./serialize-json-ld.ts";

export { isSharePath };

const APP_NAME = "Looktag";

export type SharePageKind = "look" | "house" | "collection" | "creator" | "echo";

export type ShareMetaKind = SharePageKind | "style" | "feed" | "houses";

export function shareKindFromPath(pathname: string): SharePageKind | "app" {
  if (/^\/looks\/[^/]+$/.test(pathname)) return "look";
  if (/^\/echo\/[^/]+$/.test(pathname)) return "echo";
  if (/^\/creators\/[^/]+$/.test(pathname)) return "creator";
  if (isCreatorHandlePath(pathname)) return "creator";
  if (/^\/houses\/[^/]+\/[^/]+$/.test(pathname)) return "collection";
  if (/^\/houses\/[^/]+$/.test(pathname)) return "house";
  return "app";
}

type HeaderReader = {
  url?: string;
  headers?: { get(name: string): string | null };
};

export function configuredOrigin(): string {
  if (typeof process === "undefined") return "";
  const env = (process.env.APP_URL || process.env.PUBLIC_ORIGIN || process.env.VITE_APP_URL || "").trim();
  if (!env) return "";
  try {
    const url = new URL(env);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : "";
  } catch {
    return "";
  }
}

export function originFromRequestLike(input: HeaderReader): string {
  const forwardedHost = input.headers?.get("x-forwarded-host") ?? "";
  const headerHost = input.headers?.get("host") ?? "";
  const host = (forwardedHost || headerHost).split(",")[0].trim();
  const forwardedProto = (input.headers?.get("x-forwarded-proto") ?? "").split(",")[0].trim();
  let proto = forwardedProto;
  if (!proto && input.url) {
    try {
      proto = new URL(input.url).protocol.replace(":", "");
    } catch {
      proto = "";
    }
  }
  if (!proto) {
    proto = host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https";
  }
  if (host) return `${proto}://${host}`.replace(/\/$/, "");
  if (input.url) {
    try {
      const url = new URL(input.url);
      return `${url.protocol}//${url.host}`.replace(/\/$/, "");
    } catch {
      return "";
    }
  }
  return "";
}

/**
 * Public origin for absolute URLs (canonical, og:url/og:image, sitemap, robots,
 * share links, email links). Always APP_URL when set — never the request
 * Host / X-Forwarded-Host, so one page has one canonical host. The request is
 * only a fallback for local dev and previews with no APP_URL.
 */
export function canonicalOrigin(input?: HeaderReader): string {
  const configured = configuredOrigin();
  if (configured) return configured;
  return input ? originFromRequestLike(input) : "";
}

export function resolveOrigin(fallback = ""): string {
  const configured = configuredOrigin();
  if (configured) return configured;
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin.replace(/\/$/, "");
  }
  return fallback;
}

export function absoluteUrl(path: string, origin = resolveOrigin()): string {
  if (!path) return origin;
  if (/^https?:\/\//i.test(path)) return path;
  if (!origin) return path.startsWith("/") ? path : `/${path}`;
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}

export function isCrawler(userAgent: string): boolean {
  return /bot|crawler|spider|crawling|facebookexternalhit|facebot|twitterbot|linkedinbot|slackbot|whatsapp|telegrambot|discordbot|embedly|pinterest|googlebot|bingbot|applebot|preview|ia_archiver|semrush|ahrefs/i.test(
    userAgent,
  );
}

export type ShareSurface = "crawler" | "web" | "native";

/** Best-effort layout surface from a request UA (share loaders have no viewport). */
export function surfaceFromUserAgent(userAgent: string): ShareSurface {
  if (isCrawler(userAgent)) return "crawler";
  if (/iPad|Tablet|PlayBook/i.test(userAgent)) return "web";
  if (/Mobi|Android|iPhone|iPod|webOS|BlackBerry/i.test(userAgent)) return "native";
  return "web";
}

/** Route `headers` marker; server/middleware/site-edge.ts turns it into HTTP 404 and strips it. */
export const NOT_FOUND_HEADER = "X-Looktag-Status";

export function shareCacheHeaders(found: boolean): Record<string, string> {
  if (!found) {
    return {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      [NOT_FOUND_HEADER]: "404",
    };
  }
  return {
    "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
    "X-Robots-Tag": "index, follow",
    Vary: "Accept",
  };
}

export type ShareMeta = {
  kind: ShareMetaKind;
  title: string;
  description: string;
  canonical: string;
  image: string;
  imageWidth?: number;
  imageHeight?: number;
  imageAlt?: string;
  jsonLd: Record<string, unknown>;
  extraJsonLd?: Record<string, unknown>[];
};

type Crumb = { name: string; path: string };

function breadcrumbList(crumbs: Crumb[], origin: string) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path, origin),
    })),
  };
}

function firstAbsolute(candidates: Array<string | undefined>, fallback: string, origin: string) {
  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (value) return absoluteUrl(value, origin);
  }
  return absoluteUrl(fallback, origin);
}

/** Prefer a stored detail or feed variant, then the look's imageSrc. */
export function lookShareImage(look: Pick<Look, "imageSrc" | "images">, origin = resolveOrigin()) {
  return firstAbsolute(
    [look.images?.detail, look.images?.feed, look.images?.jpeg?.detail, look.images?.jpeg?.feed],
    look.imageSrc || "/og.jpg",
    origin,
  );
}

function productJsonLd(tag: ProductTag, position: number) {
  const price = String(tag.price || "").trim();
  const currency = String(tag.currency || "EUR");
  const name = tag.name?.trim() || `Piece ${position}`;
  const brand = tag.brand?.trim();
  const url = tag.url?.trim();
  return {
    "@type": "ListItem",
    position,
    item: {
      "@type": "Product",
      name,
      brand: brand ? { "@type": "Brand", name: brand } : undefined,
      url: url || undefined,
      offers: url
        ? {
            "@type": "Offer",
            url,
            price: price || undefined,
            priceCurrency: currency,
            availability: "https://schema.org/InStock",
          }
        : undefined,
    },
  };
}

export function echoShareMeta(look: Pick<Look, "id" | "title" | "imageSrc" | "images" | "creator">, origin = resolveOrigin()): ShareMeta {
  const title = look.title?.trim() || "this look";
  const canonical = absoluteUrl(`/echo/${look.id}`, origin);
  const image = lookShareImage(look, origin);
  return {
    kind: "echo",
    title: `More like ${title}`,
    description: `More like ${title} on Looktag`,
    canonical,
    image,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `More like ${title}`,
      url: canonical,
      image,
    },
  };
}

export function lookShareMeta(look: Look, origin = resolveOrigin()): ShareMeta {
  const canonical = absoluteUrl(`/looks/${look.id}`, origin);
  const image = lookShareImage(look, origin);
  const description = describeLook({
    title: look.title,
    caption: look.caption,
    creator: look.creator,
    pieces: look.tags,
    categories: look.moods,
  });
  const pieces = look.tags.map((tag, index) => productJsonLd(tag, index + 1));
  return {
    kind: "look",
    title: `${look.title} — ${APP_NAME}`,
    description,
    canonical,
    image,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CreativeWork",
      name: look.title,
      description,
      url: canonical,
      image,
      author: { "@type": "Person", name: look.creator },
      isPartOf: { "@type": "WebSite", name: APP_NAME, url: origin || canonical },
      mainEntity: {
        "@type": "ItemList",
        name: look.title,
        numberOfItems: pieces.length,
        itemListElement: pieces,
      },
    },
    extraJsonLd: [
      breadcrumbList(
        [
          { name: APP_NAME, path: "/" },
          { name: look.title, path: `/looks/${look.id}` },
        ],
        origin,
      ),
    ],
  };
}

export function creatorShareMeta(creator: CreatorProfile, origin = resolveOrigin(), _imageSrc = "", _avatar = ""): ShareMeta {
  const canonical = absoluteUrl(`/${encodeURIComponent(creator.handle)}`, origin);
  const title = `${creator.displayName} (@${creator.handle}) on ${APP_NAME}`;
  const description = creator.bio.trim() || `${creator.looks} ${creator.looks === 1 ? "look" : "looks"} on ${APP_NAME}`;
  const image = absoluteUrl(`/og/creator/${encodeURIComponent(creator.handle)}.png`, origin);
  const imageAlt = `${creator.displayName} (@${creator.handle}) on ${APP_NAME}`;
  return {
    kind: "creator",
    title,
    description,
    canonical,
    image,
    imageWidth: 1200,
    imageHeight: 630,
    imageAlt,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "ProfilePage",
      name: creator.displayName,
      description,
      url: canonical,
      image,
    },
  };
}

export function houseShareMeta(
  label: FashionLabel,
  origin = resolveOrigin(),
  imageSrc = "",
  extra?: { lines?: readonly (string | null | undefined)[] },
): ShareMeta {
  const canonical = absoluteUrl(`/houses/${label.id}`, origin);
  const description = describeHouse({
    name: label.name,
    bio: label.bio,
    city: label.city,
    scouted: label.scouted,
    categories: label.moods,
    lines: extra?.lines,
  });
  const title = label.scouted
    ? `${label.name} — Scouted on ${APP_NAME}`
    : `${label.name} — ${APP_NAME}`;
  const image = absoluteUrl(imageSrc || "/og.jpg", origin);
  return {
    kind: "house",
    title,
    description,
    canonical,
    image,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Brand",
      name: label.name,
      description,
      url: canonical,
      image,
      slogan: label.scouted ? "Scouted" : undefined,
      address: label.city ? { "@type": "PostalAddress", addressLocality: label.city } : undefined,
    },
    extraJsonLd: [
      breadcrumbList(
        [
          { name: APP_NAME, path: "/" },
          { name: "Houses", path: "/houses" },
          { name: label.name, path: `/houses/${label.id}` },
        ],
        origin,
      ),
    ],
  };
}

export function collectionShareMeta(
  label: FashionLabel,
  collection: FashionCollection,
  origin = resolveOrigin(),
  imageSrc = "",
): ShareMeta {
  const canonical = absoluteUrl(`/houses/${label.id}/${collection.slug}`, origin);
  const description =
    collection.caption.trim() ||
    `${collection.name} by ${label.name} — a collection on ${APP_NAME}.`;
  const title = `${collection.name} — ${label.name}`;
  const image = absoluteUrl(imageSrc || "/og.jpg", origin);
  return {
    kind: "collection",
    title,
    description,
    canonical,
    image,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: collection.name,
      description,
      url: canonical,
      image,
      isPartOf: {
        "@type": "Brand",
        name: label.name,
        url: absoluteUrl(`/houses/${label.id}`, origin),
      },
      about: collection.season || undefined,
    },
    extraJsonLd: [
      breadcrumbList(
        [
          { name: APP_NAME, path: "/" },
          { name: "Houses", path: "/houses" },
          { name: label.name, path: `/houses/${label.id}` },
          { name: collection.name, path: `/houses/${label.id}/${collection.slug}` },
        ],
        origin,
      ),
    ],
  };
}

const FEED_DESCRIPTION =
  "Shoppable looks on the web and on your phone. Pin product pages from Zalando, Zara, COS and more — tap a piece to shop its product page.";

export function feedShareMeta(looks: readonly Look[], origin = resolveOrigin()): ShareMeta {
  const canonical = absoluteUrl("/", origin);
  const title = `Looks — ${APP_NAME}`;
  return {
    kind: "feed",
    title,
    description: FEED_DESCRIPTION,
    canonical,
    image: absoluteUrl("/og.jpg", origin),
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Looks",
      url: canonical,
      numberOfItems: looks.length,
      itemListElement: looks.map((look, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: look.title,
        url: absoluteUrl(`/looks/${look.id}`, origin),
      })),
    },
  };
}

export function housesIndexShareMeta(origin = resolveOrigin()): ShareMeta {
  const canonical = absoluteUrl("/houses", origin);
  const title = `Houses — ${APP_NAME}`;
  const description = "Scouted fashion houses, then the rest. Picked by Looktag.";
  return {
    kind: "houses",
    title,
    description,
    canonical,
    image: absoluteUrl("/og.jpg", origin),
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: title,
      description,
      url: canonical,
    },
  };
}

export type StyleSharePage = {
  style: { id: string; name: string; imageSrc: string; description?: string };
  houseName: string;
  lineName: string;
  lineSlug: string;
  labelId: string;
};

export function styleShareMeta(page: StyleSharePage, origin = resolveOrigin()): ShareMeta {
  const path = `/houses/${page.labelId}/${page.lineSlug}/${page.style.id}`;
  const canonical = absoluteUrl(path, origin);
  const description =
    page.style.description?.trim() ||
    `${page.style.name} from ${page.lineName} by ${page.houseName} on ${APP_NAME}.`;
  const title = `${page.style.name} — ${page.houseName}`;
  const image = absoluteUrl(page.style.imageSrc || "/og.jpg", origin);
  const linePath = `/houses/${page.labelId}/${page.lineSlug}`;
  return {
    kind: "style",
    title,
    description,
    canonical,
    image,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CreativeWork",
      name: page.style.name,
      description,
      url: canonical,
      image,
      isPartOf: {
        "@type": "CollectionPage",
        name: page.lineName,
        url: absoluteUrl(linePath, origin),
      },
    },
    extraJsonLd: [
      breadcrumbList(
        [
          { name: APP_NAME, path: "/" },
          { name: "Houses", path: "/houses" },
          { name: page.houseName, path: `/houses/${page.labelId}` },
          { name: page.lineName, path: linePath },
          { name: page.style.name, path },
        ],
        origin,
      ),
    ],
  };
}

/** Sitewide Organization and WebSite graph for the root layout. */
export function siteJsonLd(origin = resolveOrigin()) {
  const url = absoluteUrl("/", origin);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: APP_NAME,
        url,
        logo: absoluteUrl("/og.jpg", origin),
      },
      {
        "@type": "WebSite",
        name: APP_NAME,
        url,
      },
    ],
  };
}

export function notFoundShareHead(kind: SharePageKind) {
  const noun = kind === "house" ? "House" : kind === "collection" ? "Collection" : kind === "creator" ? "Creator" : kind === "echo" ? "Echo" : "Look";
  return {
    meta: [{ title: `${noun} not found — ${APP_NAME}` }, { name: "robots", content: "noindex" }],
  };
}

export function shareHead(meta: ShareMeta) {
  const ogType = meta.kind === "house" || meta.kind === "creator" ? "profile" : meta.kind === "look" || meta.kind === "style" ? "article" : "website";
  return {
    meta: [
      { title: meta.title },
      { name: "description", content: meta.description },
      { name: "robots", content: "index,follow" },
      { name: "looktag:share", content: meta.kind },
      { property: "og:site_name", content: APP_NAME },
      { property: "og:title", content: meta.title },
      { property: "og:description", content: meta.description },
      { property: "og:url", content: meta.canonical },
      { property: "og:type", content: ogType },
      { property: "og:image", content: meta.image },
      ...(meta.imageWidth ? [{ property: "og:image:width", content: String(meta.imageWidth) }] : []),
      ...(meta.imageHeight ? [{ property: "og:image:height", content: String(meta.imageHeight) }] : []),
      ...(meta.imageAlt ? [{ property: "og:image:alt", content: meta.imageAlt }] : []),
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: meta.title },
      { name: "twitter:description", content: meta.description },
      { name: "twitter:image", content: meta.image },
    ],
    links: [{ rel: "canonical", href: meta.canonical }],
    scripts: [
      {
        type: "application/ld+json",
        children: serializeJsonLd(meta.jsonLd),
      },
      ...(meta.extraJsonLd ?? []).map((block) => ({
        type: "application/ld+json",
        children: serializeJsonLd(block),
      })),
    ],
  };
}
