import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  absoluteUrl,
  collectionShareMeta,
  creatorShareMeta,
  feedShareMeta,
  houseShareMeta,
  housesIndexShareMeta,
  isCrawler,
  isSharePath,
  lookShareMeta,
  originFromRequestLike,
  shareCacheHeaders,
  shareHead,
  shareKindFromPath,
  siteJsonLd,
  styleShareMeta,
  surfaceFromUserAgent,
} from "./share-meta.ts";

describe("isSharePath", () => {
  it("treats look, house, and collection profiles as anonymous share pages", () => {
    assert.equal(isSharePath("/looks/seed-sunday-coat"), true);
    assert.equal(isSharePath("/echo/seed-sunday-coat"), true);
    assert.equal(isSharePath("/creators/seed-maya-chen"), true);
    assert.equal(isSharePath("/maya-chen"), true);
    assert.equal(isSharePath("/@maya-chen"), true);
    assert.equal(isSharePath("/@maya-chen/edit"), false);
    assert.equal(isSharePath("/about"), false);
    assert.equal(isSharePath("/robots.txt"), false);
    assert.equal(isSharePath("/creators/seed-maya-chen/edit"), false);
    assert.equal(isSharePath("/houses/label-atelier-noir"), true);
    assert.equal(isSharePath("/houses/label-atelier-noir/kinkistyles"), true);
    assert.equal(isSharePath("/looks/seed-sunday-coat/edit"), false);
    assert.equal(isSharePath("/houses"), false);
    assert.equal(isSharePath("/"), false);
  });
});

describe("shareKindFromPath", () => {
  it("names look, house, and collection permalinks", () => {
    assert.equal(shareKindFromPath("/looks/seed-sunday-coat"), "look");
    assert.equal(shareKindFromPath("/echo/seed-sunday-coat"), "echo");
    assert.equal(shareKindFromPath("/creators/seed-maya-chen"), "creator");
    assert.equal(shareKindFromPath("/maya-chen"), "creator");
    assert.equal(shareKindFromPath("/@maya-chen"), "creator");
    assert.equal(shareKindFromPath("/about"), "app");
    assert.equal(shareKindFromPath("/houses/label-atelier-noir"), "house");
    assert.equal(shareKindFromPath("/houses/label-atelier-noir/kinkistyles"), "collection");
    assert.equal(shareKindFromPath("/houses/label-atelier-noir/kinkistyles/style-coat"), "app");
    assert.equal(shareKindFromPath("/"), "app");
  });
});

describe("creatorShareMeta", () => {
  it("builds a canonical profile preview and safely serializes creator content", () => {
    const creator = {
      userId: "seed-maya-chen",
      displayName: "Maya Chen",
      handle: "maya-chen",
      city: "",
      bio: "</script><script>alert(1)</script>",
      looks: 1,
      lookCount: 1,
      linkUrl: "",
      instagramHandle: "",
      followerCount: 0,
      pins: 0,
      compared: 0,
      score: 0,
    };
    const meta = creatorShareMeta(creator, "https://looktag.example", "/looks/maya.jpg");
    assert.equal(meta.title, "Maya Chen (@maya-chen) on Looktag");
    assert.equal(meta.canonical, "https://looktag.example/maya-chen");
    assert.equal(meta.image, "https://looktag.example/og/creator/maya-chen.png");
    assert.equal(meta.imageWidth, 1200);
    assert.equal(meta.imageHeight, 630);
    assert.equal(meta.imageAlt, "Maya Chen (@maya-chen) on Looktag");
    const head = shareHead(meta);
    assert.ok(head.meta.some((row) => "property" in row && row.property === "og:type" && row.content === "profile"));
    assert.equal(head.meta.find((row) => "property" in row && row.property === "og:image")?.content, meta.image);
    assert.equal(head.meta.find((row) => "property" in row && row.property === "og:image:width")?.content, "1200");
    assert.equal(head.meta.find((row) => "property" in row && row.property === "og:image:height")?.content, "630");
    assert.equal(
      head.meta.find((row) => "property" in row && row.property === "og:image:alt")?.content,
      "Maya Chen (@maya-chen) on Looktag",
    );
    assert.ok(!head.scripts[0].children.includes("</script>"));
    assert.equal(JSON.parse(head.scripts[0].children).description, creator.bio);
    assert.equal(creatorShareMeta({ ...creator, bio: "" }, "https://looktag.example").description, "1 look on Looktag");
    assert.equal(
      creatorShareMeta(creator, "https://looktag.example", "data:image/jpeg;base64,AAAA").image,
      "https://looktag.example/og/creator/maya-chen.png",
    );
    assert.equal(
      creatorShareMeta(creator, "https://looktag.example", "data:image/jpeg;base64,AAAA", "/avatar.jpg").image,
      "https://looktag.example/og/creator/maya-chen.png",
    );
  });
});

describe("absoluteUrl", () => {
  it("prefixes a host onto in-app paths", () => {
    assert.equal(absoluteUrl("/looks/a", "https://looktag.example"), "https://looktag.example/looks/a");
    assert.equal(absoluteUrl("https://cdn.test/x.jpg", "https://looktag.example"), "https://cdn.test/x.jpg");
  });
});

describe("originFromRequestLike", () => {
  it("prefers forwarded host and proto so any reverse proxy works", () => {
    const headers = new Headers({
      host: "127.0.0.1:8080",
      "x-forwarded-host": "looktag.example",
      "x-forwarded-proto": "https",
    });
    assert.equal(
      originFromRequestLike({ url: "http://127.0.0.1:8080/looks/a", headers }),
      "https://looktag.example",
    );
  });
});

describe("isCrawler", () => {
  it("recognises link unfurlers and search bots", () => {
    assert.equal(isCrawler("Twitterbot/1.0"), true);
    assert.equal(isCrawler("facebookexternalhit/1.1"), true);
    assert.equal(isCrawler("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"), false);
  });
});

describe("surfaceFromUserAgent", () => {
  it("labels crawlers, phones, and desktop browsers", () => {
    assert.equal(surfaceFromUserAgent("Twitterbot/1.0"), "crawler");
    assert.equal(surfaceFromUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"), "native");
    assert.equal(
      surfaceFromUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120"),
      "web",
    );
    assert.equal(surfaceFromUserAgent("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)"), "web");
  });
});

describe("shareCacheHeaders", () => {
  it("makes found share pages public and missing ones private", () => {
    assert.equal(shareCacheHeaders(true)["Cache-Control"]?.includes("public"), true);
    assert.equal(shareCacheHeaders(false)["X-Robots-Tag"], "noindex");
  });
});

describe("lookShareMeta", () => {
  it("builds a crawler title, canonical, Open Graph, and JSON-LD for a look", () => {
    const meta = lookShareMeta(
      {
        id: "seed-sunday-coat",
        userId: "editorial",
        title: "Sunday Coat",
        caption: "Camel wool, cream knit.",
        creator: "Maya Chen",
        imageSrc: "/looks/sunday-coat.webp",
        createdAt: 1,
        updatedAt: 1,
        tags: [
          {
            id: "coat",
            x: 50,
            y: 40,
            name: "Camel Coat",
            brand: "COS",
            price: "279",
            currency: "EUR",
            url: "https://www.cos.com/coat",
            retailerId: "cos",
          },
        ],
      },
      "https://looktag.example",
    );
    assert.equal(meta.title, "Sunday Coat — Looktag");
    assert.match(meta.description, /Camel wool/);
    assert.equal(meta.canonical, "https://looktag.example/looks/seed-sunday-coat");
    assert.equal(meta.image, "https://looktag.example/looks/sunday-coat.webp");
    assert.equal(meta.jsonLd["@type"], "CreativeWork");
    const head = shareHead(meta);
    const ogImage = head.meta.find((row) => "property" in row && row.property === "og:image");
    assert.equal(ogImage?.content, meta.image);
    assert.ok(head.meta.some((row) => "name" in row && row.name === "looktag:share"));
    const crumbs = JSON.parse(String(head.scripts[1]?.children));
    assert.equal(crumbs["@type"], "BreadcrumbList");
    assert.equal(crumbs.itemListElement.at(-1).name, "Sunday Coat");
  });

  it("prefers the detail variant, then the feed variant, then imageSrc", () => {
    const origin = "https://looktag.example";
    const withDetail = lookShareMeta(
      {
        id: "look-1",
        userId: "u",
        title: "Coat",
        caption: "Wool",
        creator: "Ada",
        imageSrc: "/looks/sunday-coat.webp",
        images: {
          thumb: "https://cdn.example/thumb.webp",
          feed: "https://cdn.example/feed.webp",
          card: "https://cdn.example/card.webp",
          detail: "https://cdn.example/detail.webp",
          jpeg: {
            thumb: "https://cdn.example/thumb.jpg",
            feed: "https://cdn.example/feed.jpg",
            card: "https://cdn.example/card.jpg",
            detail: "https://cdn.example/detail.jpg",
          },
          width: 10,
          height: 10,
          srcWidth: { thumb: 1, feed: 2, card: 3, detail: 4 },
        },
        createdAt: 1,
        updatedAt: 1,
        tags: [],
      },
      origin,
    );
    assert.equal(withDetail.image, "https://cdn.example/detail.webp");
    const multi = lookShareMeta(
      {
        ...{
          id: "look-1",
          userId: "u",
          title: "Coat",
          caption: "Wool",
          creator: "Ada",
          imageSrc: "/looks/sunday-coat.webp",
          images: {
            thumb: "https://cdn.example/thumb.webp",
            feed: "https://cdn.example/feed.webp",
            card: "https://cdn.example/card.webp",
            detail: "https://cdn.example/detail.webp",
            jpeg: {
              thumb: "https://cdn.example/thumb.jpg",
              feed: "https://cdn.example/feed.jpg",
              card: "https://cdn.example/card.jpg",
              detail: "https://cdn.example/detail.jpg",
            },
            width: 10,
            height: 10,
            srcWidth: { thumb: 1, feed: 2, card: 3, detail: 4 },
          },
          createdAt: 1,
          updatedAt: 1,
          tags: [],
        },
        gallery: [
          {
            id: "back",
            imageSrc: "https://cdn.example/back.webp",
            images: {
              thumb: "https://cdn.example/back-thumb.webp",
              feed: "https://cdn.example/back-feed.webp",
              card: "https://cdn.example/back-card.webp",
              detail: "https://cdn.example/back-detail.webp",
              jpeg: {
                thumb: "https://cdn.example/back-thumb.jpg",
                feed: "https://cdn.example/back-feed.jpg",
                card: "https://cdn.example/back-card.jpg",
                detail: "https://cdn.example/back-detail.jpg",
              },
              width: 10,
              height: 10,
              srcWidth: { thumb: 1, feed: 2, card: 3, detail: 4 },
            },
          },
        ],
      },
      origin,
    );
    assert.equal(multi.image, "https://cdn.example/detail.webp");
    const feedOnly = lookShareMeta(
      {
        id: "look-1",
        userId: "u",
        title: "Coat",
        caption: "Wool",
        creator: "Ada",
        imageSrc: "/looks/sunday-coat.webp",
        images: {
          thumb: "",
          feed: "https://cdn.example/feed.webp",
          card: "",
          detail: "",
          jpeg: { thumb: "", feed: "", card: "", detail: "" },
          width: 10,
          height: 10,
          srcWidth: { thumb: 1, feed: 2, card: 3, detail: 4 },
        },
        createdAt: 1,
        updatedAt: 1,
        tags: [],
      },
      origin,
    );
    assert.equal(feedOnly.image, "https://cdn.example/feed.webp");
  });
});

describe("houseShareMeta", () => {
  it("marks Scouted houses in the share title and uses a collection image", () => {
    const meta = houseShareMeta(
      {
        id: "label-atelier-noir",
        name: "Atelier Noir",
        handle: "ateliernoir",
        bio: "Evening tailoring.",
        city: "Paris",
        moods: ["evening"],
        scouted: true,
        status: "approved",
        createdAt: 1,
      },
      "https://looktag.example",
      "/looks/gallery-hour.webp",
    );
    assert.equal(meta.title, "Atelier Noir — Scouted on Looktag");
    assert.equal(meta.canonical, "https://looktag.example/houses/label-atelier-noir");
    assert.equal(meta.image, "https://looktag.example/looks/gallery-hour.webp");
    assert.equal(meta.jsonLd["@type"], "Brand");
  });
});

describe("collectionShareMeta", () => {
  it("builds a CollectionPage permalink under the house", () => {
    const meta = collectionShareMeta(
      {
        id: "label-atelier-noir",
        name: "Atelier Noir",
        handle: "ateliernoir",
        bio: "Evening tailoring.",
        city: "Paris",
        moods: ["evening"],
        scouted: true,
        status: "approved",
        createdAt: 1,
      },
      {
        id: "col-noir-kinkistyles",
        labelId: "label-atelier-noir",
        name: "Kinkistyles",
        slug: "kinkistyles",
        caption: "Sculptural black.",
        season: "Capsule",
        moods: ["evening"],
        sortOrder: 0,
        createdAt: 1,
      },
      "https://looktag.example",
      "/looks/gallery-hour.webp",
    );
    assert.equal(meta.title, "Kinkistyles — Atelier Noir");
    assert.equal(meta.canonical, "https://looktag.example/houses/label-atelier-noir/kinkistyles");
    assert.equal(meta.kind, "collection");
    assert.equal(meta.jsonLd["@type"], "CollectionPage");
    const head = shareHead(meta);
    const ogType = head.meta.find((row) => "property" in row && row.property === "og:type");
    assert.equal(ogType?.content, "website");
    const crumbs = JSON.parse(String(head.scripts[1]?.children));
    assert.equal(crumbs["@type"], "BreadcrumbList");
    assert.equal(crumbs.itemListElement.length, 4);
  });
});

describe("feed, houses index, and style share meta", () => {
  it("builds feed ItemList, houses index tags, style tags, and the site graph", () => {
    const origin = "https://looktag.example";
    const feed = feedShareMeta(
      [
        {
          id: "seed-sunday-coat",
          userId: "editorial",
          title: "Sunday Coat",
          caption: "Camel wool.",
          creator: "Maya Chen",
          imageSrc: "/looks/sunday-coat.webp",
          createdAt: 1,
          updatedAt: 1,
          tags: [],
        },
      ],
      origin,
    );
    const feedHead = shareHead(feed);
    assert.equal(feed.title, "Looks — Looktag");
    assert.equal(feed.canonical, "https://looktag.example/");
    assert.equal(feed.jsonLd["@type"], "ItemList");
    assert.equal(feed.jsonLd.numberOfItems, 1);
    assert.equal(feedHead.meta.find((row) => "property" in row && row.property === "og:title")?.content, feed.title);
    assert.equal(feedHead.meta.find((row) => "name" in row && row.name === "twitter:card")?.content, "summary_large_image");
    assert.equal(feedHead.links[0]?.href, feed.canonical);

    const houses = housesIndexShareMeta(origin);
    const housesHead = shareHead(houses);
    assert.equal(houses.canonical, "https://looktag.example/houses");
    assert.equal(housesHead.meta.find((row) => "property" in row && row.property === "og:url")?.content, houses.canonical);
    assert.equal(housesHead.meta.find((row) => "name" in row && row.name === "twitter:title")?.content, houses.title);

    const style = styleShareMeta(
      {
        style: { id: "style-coat", name: "Wool Coat", imageSrc: "/looks/sunday-coat.webp", description: "Heavy wool." },
        houseName: "Atelier Noir",
        lineName: "Kinkistyles",
        lineSlug: "kinkistyles",
        labelId: "label-atelier-noir",
      },
      origin,
    );
    const styleHead = shareHead(style);
    assert.equal(style.canonical, "https://looktag.example/houses/label-atelier-noir/kinkistyles/style-coat");
    assert.equal(style.jsonLd["@type"], "CreativeWork");
    assert.equal(styleHead.meta.find((row) => "property" in row && row.property === "og:image")?.content, style.image);
    const styleCrumbs = JSON.parse(String(styleHead.scripts[1]?.children));
    assert.equal(styleCrumbs["@type"], "BreadcrumbList");
    assert.equal(styleCrumbs.itemListElement.length, 5);

    const site = siteJsonLd(origin);
    const types = (site["@graph"] as Array<{ "@type": string }>).map((node) => node["@type"]);
    assert.deepEqual(types, ["Organization", "WebSite"]);
  });
});


describe("canonicalOrigin", () => {
  const read = (h: Record<string, string>) => ({ get: (k: string) => h[k.toLowerCase()] ?? null });
  it("uses APP_URL over the request host and drops any path", async () => {
    const { canonicalOrigin } = await import("./share-meta.ts");
    const prev = process.env.APP_URL;
    process.env.APP_URL = "https://thelooktag.com/some/path";
    try {
      assert.equal(canonicalOrigin(read({ host: "looktag.onrender.com" }) as never), "https://thelooktag.com");
      assert.equal(absoluteUrl("/looks/a"), "https://thelooktag.com/looks/a");
    } finally {
      if (prev === undefined) delete process.env.APP_URL;
      else process.env.APP_URL = prev;
    }
  });
});
