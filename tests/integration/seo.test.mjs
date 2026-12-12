/**
 * SSR HTML for public share tags, plus sitemap, robots, and llms.txt.
 *
 *   node --test tests/integration/seo.test.mjs
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer as createVite } from "vite";
import { randomBytes } from "node:crypto";

let vite;
let base;
let sql;

const ORIGIN = "https://looktag.example";

function decode(value) {
  return value
    .replaceAll("&" + "amp;", "&")
    .replaceAll("&" + "quot;", '"')
    .replaceAll("&" + "#39;", "'")
    .replaceAll("&" + "lt;", "<")
    .replaceAll("&" + "gt;", ">");
}

function elements(html, name) {
  return [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))].map((match) => {
    const attrs = {};
    for (const attr of match[0].matchAll(/([\w:-]+)=["']([^"']*)["']/g)) {
      attrs[attr[1].toLowerCase()] = decode(attr[2]);
    }
    return attrs;
  });
}

function metaContent(html, key) {
  const hit = elements(html, "meta").find((row) => row.property === key || row.name === key);
  return hit?.content ?? "";
}

function jsonLd(html) {
  return [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map(
    (match) => JSON.parse(decode(match[1].trim())),
  );
}

function assertShare(html, { title, canonical }) {
  const titles = [...html.matchAll(/<title>([^<]*)<\/title>/gi)].map((match) => decode(match[1]));
  assert.ok(titles.some((value) => title.test(value)), `titles ${titles.join(" | ")} missing ${title}`);
  const link = elements(html, "link").find((row) => row.rel === "canonical");
  assert.equal(link?.href, canonical);
  const ogTitle = metaContent(html, "og:title");
  assert.match(ogTitle, title);
  assert.equal(metaContent(html, "og:url"), canonical);
  assert.ok(metaContent(html, "og:image"));
  assert.equal(metaContent(html, "twitter:card"), "summary_large_image");
  assert.equal(metaContent(html, "twitter:title"), ogTitle);
  const blocks = jsonLd(html);
  const types = blocks.flatMap((block) => {
    if (Array.isArray(block["@graph"])) return block["@graph"].map((node) => node["@type"]);
    return [block["@type"]];
  });
  assert.ok(types.includes("Organization"), `missing Organization in ${types.join(",")}`);
  assert.ok(types.includes("WebSite"), `missing WebSite in ${types.join(",")}`);
  return { pageTitle: ogTitle, blocks, types };
}

describe("public SEO and GEO HTML", { timeout: 180_000 }, () => {
  before(async () => {
    process.env.APP_URL = ORIGIN;
    process.env.DB_PROVIDER = "pglite";
    process.env.LOOKTAG_ALLOW_EPHEMERAL_DB = "1";
    vite = await createVite({
      server: { host: "127.0.0.1", port: 0 },
      logLevel: "silent",
    });
    const database = await vite.ssrLoadModule("/src/lib/db.ts");
    sql = await database.getSql();
    const stamp = randomBytes(4).toString("hex");
    const lookId = `seo-look-${stamp}`;
    const labelId = `label-seo-${stamp}`;
    const collectionId = `col-seo-${stamp}`;
    const styleId = `style-seo-${stamp}`;
    const variants = {
      hash: "seo",
      prefix: "photos/seo",
      width: 100,
      height: 120,
      files: [
        { size: "detail", format: "webp", key: "photos/seo/detail.webp", w: 100, h: 120 },
        { size: "feed", format: "webp", key: "photos/seo/feed.webp", w: 40, h: 48 },
        { size: "thumb", format: "webp", key: "photos/seo/thumb.webp", w: 10, h: 12 },
        { size: "card", format: "webp", key: "photos/seo/card.webp", w: 20, h: 24 },
        { size: "detail", format: "jpeg", key: "photos/seo/detail.jpg", w: 100, h: 120 },
        { size: "feed", format: "jpeg", key: "photos/seo/feed.jpg", w: 40, h: 48 },
        { size: "thumb", format: "jpeg", key: "photos/seo/thumb.jpg", w: 10, h: 12 },
        { size: "card", format: "jpeg", key: "photos/seo/card.jpg", w: 20, h: 24 },
      ],
    };
    await sql.query(
      `insert into looks (
        id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json,
        pin_count, compared_count, retailer_count, published, created_at, updated_at
      ) values ($1,$2,$3,$4,$5,$6,$7,'[]','[]',0,0,0,true,$8,$8)`,
      [
        lookId,
        "seo-user",
        "SEO Coat",
        "Heavy wool.",
        "Ada",
        "/looks/sunday-coat.webp",
        JSON.stringify(variants),
        Date.now(),
      ],
    );
    await sql.query(
      `insert into fashion_labels (
        id, name, handle, bio, city, moods_json, scouted, created_at, status, website, cover_src
      ) values ($1,$2,$3,$4,$5,'[]',true,$6,'approved','','')`,
      [labelId, "SEO House", `seohouse${stamp}`, "A house.", "Paris", Date.now()],
    );
    await sql.query(
      `insert into fashion_collections (
        id, label_id, name, slug, caption, season, moods_json, sort_order, created_at
      ) values ($1,$2,$3,$4,'','','[]',0,$5)`,
      [collectionId, labelId, "SEO Line", "seo-line", Date.now()],
    );
    await sql.query(
      `insert into fashion_styles (
        id, label_id, collection_id, name, description, image_src, images_json, sort_order, created_at
      ) values ($1,$2,$3,$4,$5,$6,'[]',0,$7)`,
      [styleId, labelId, collectionId, "Wool Coat", "Heavy wool.", "/looks/sunday-coat.webp", Date.now()],
    );
    await vite.listen();
    const address = vite.httpServer.address();
    base = `http://127.0.0.1:${address.port}`;
    globalThis.__seo = { lookId, labelId, styleId };
  });

  after(async () => {
    await vite?.close();
  });

  it("renders feed title, canonical, Open Graph, Twitter, and ItemList JSON-LD", async () => {
    const res = await fetch(`${base}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    const share = assertShare(html, { title: /Looks — Looktag/, canonical: `${ORIGIN}/` });
    assert.ok(share.types.includes("ItemList"));
    const list = share.blocks.find((block) => block["@type"] === "ItemList");
    assert.equal(list.itemListElement.some((item) => item.name === "SEO Coat"), true);
  });

  it("renders houses index canonical, Open Graph, and Twitter tags", async () => {
    const res = await fetch(`${base}/houses`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assertShare(html, { title: /Houses — Looktag/, canonical: `${ORIGIN}/houses` });
  });

  it("renders style share meta when the style exists", async () => {
    const { labelId, styleId } = globalThis.__seo;
    const path = `/houses/${labelId}/seo-line/${styleId}`;
    const res = await fetch(`${base}${path}`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("cache-control") ?? "", /public, s-maxage=120/);
    const html = await res.text();
    const share = assertShare(html, { title: /Wool Coat — SEO House/, canonical: `${ORIGIN}${path}` });
    assert.ok(share.types.includes("CreativeWork"));
    assert.ok(share.types.includes("BreadcrumbList"));
  });

  it("uses the detail image variant on a look page", async () => {
    const { lookId } = globalThis.__seo;
    const res = await fetch(`${base}/looks/${lookId}`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("cache-control") ?? "", /public, s-maxage=120/);
    const html = await res.text();
    const share = assertShare(html, { title: /SEO Coat — Looktag/, canonical: `${ORIGIN}/looks/${lookId}` });
    assert.match(metaContent(html, "og:image"), /\/storage\/photos\/seo\/detail\.webp$/);
    assert.ok(share.types.includes("CreativeWork"));
    assert.ok(share.types.includes("BreadcrumbList"));
  });

  it("keeps creator claim previews out of indexing, canonical tags, and JSON-LD", async () => {
    const token = "A".repeat(43);
    const res = await fetch(`${base}/preview/${token}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.get("referrer-policy"), "no-referrer");
    assert.match(res.headers.get("x-robots-tag") ?? "", /noindex, nofollow, noarchive/i);
    const html = await res.text();
    assert.match(html, /name="robots" content="noindex, nofollow, noarchive"/);
    assert.equal(elements(html, "link").some((row) => row.rel === "canonical"), false);
    assert.equal(jsonLd(html).length, 0);
    assert.match(metaContent(html, "og:image"), /\/og\.jpg$/);
  });

  it("keeps authored markup inside the look page JSON-LD scripts", async () => {
    const lookId = `seo-markup-${randomBytes(4).toString("hex")}`;
    const title = 'Coat </script><script id="injected">alert(1)</script>';
    const caption = "Wool <silk> & linen.";
    await sql.query(
      `insert into looks (
        id, user_id, title, caption, creator_name, image_src, moods_json, tags_json,
        pin_count, compared_count, retailer_count, published, created_at, updated_at
      ) values ($1,$2,$3,$4,$5,$6,'[]','[]',0,0,0,true,$7,$7)`,
      [lookId, "seo-user", title, caption, "Ada <Creator>", "/looks/sunday-coat.jpg", Date.now()],
    );

    const res = await fetch(`${base}/looks/${lookId}`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.equal(elements(html, "script").filter((script) => script.id === "injected").length, 0);
    const scripts = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    assert.equal(scripts.length, 3);
    for (const script of scripts) assert.equal(script[1].includes("<"), false);
    const blocks = scripts.map((script) => JSON.parse(script[1]));
    assert.deepEqual(blocks.map((block) => block["@type"] ?? "@graph"), ["@graph", "CreativeWork", "BreadcrumbList"]);
    assert.equal(blocks[1].name, title);
    assert.ok(blocks[1].description.includes(caption));
    assert.equal(blocks[1].author.name, "Ada <Creator>");
    assert.equal(blocks[2].itemListElement.at(-1).name, title);
  });

  it("lists styles and legal pages in the sitemap and keeps creators out", async () => {
    const { labelId, styleId, lookId } = globalThis.__seo;
    const res = await fetch(`${base}/sitemap.xml`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "public, max-age=300");
    const xml = await res.text();
    for (const path of ["/privacy", "/terms", "/impressum", "/about", `/looks/${lookId}`, `/houses/${labelId}/seo-line/${styleId}`]) {
      assert.match(xml, new RegExp(`<loc>${ORIGIN}${path}</loc>`));
    }
    assert.equal(xml.includes("/creators"), false);
  });

  it("disallows private paths in robots.txt", async () => {
    const res = await fetch(`${base}/robots.txt`);
    assert.equal(res.status, 200);
    const body = await res.text();
    assert.match(body, /Allow: \//);
    assert.match(body, /Disallow: \/admin/);
    assert.match(body, /Disallow: \/create/);
    assert.match(body, /Disallow: \/login/);
    assert.match(body, /Disallow: \/api/);
    assert.match(body, new RegExp(`Sitemap: ${ORIGIN}/sitemap.xml`));
  });

  it("serves a plain-text llms.txt that points at the sitemap", async () => {
    const res = await fetch(`${base}/llms.txt`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /text\/plain/);
    assert.equal(res.headers.get("cache-control"), "public, max-age=3600");
    const body = await res.text();
    assert.match(body, /Looktag publishes shoppable looks/);
    assert.match(body, new RegExp(`${ORIGIN}/houses`));
    assert.match(body, new RegExp(`${ORIGIN}/sitemap.xml`));
    assert.equal(body.includes("/creators"), false);
  });
});
