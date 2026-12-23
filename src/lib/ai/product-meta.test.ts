import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fetchProductMeta, metaHasPriceLeak, parseProductMeta } from "./product-meta.ts";

const PAGE = "https://www.cos.com/en/wool-coat";

describe("parseProductMeta", () => {
  it("reads JSON-LD Product fields and ignores offers and prices", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({
      "@type": "Product",
      name: "Wool coat",
      brand: { "@type": "Brand", name: "COS" },
      url: "https://www.cos.com/en/wool-coat",
      offers: {
        "@type": "Offer",
        price: "129.00",
        priceCurrency: "EUR",
        lowPrice: "99.00",
      },
      price: "129.00",
    })}</script>
    <meta property="og:title" content="Ignore me">
    <meta property="og:price:amount" content="129.00">`;
    const meta = parseProductMeta(html, PAGE);
    assert.deepEqual(meta, {
      title: "Wool coat",
      brand: "COS",
      canonicalUrl: "https://www.cos.com/en/wool-coat",
      retailerDomain: "cos.com",
    });
    assert.equal(metaHasPriceLeak(meta), false);
    assert.equal("price" in meta, false);
    assert.equal(JSON.stringify(meta).includes("129"), false);
    assert.equal(JSON.stringify(meta).includes("EUR"), false);
  });

  it("walks @graph Product nodes", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({
      "@graph": [
        { "@type": "WebPage", name: "Shop" },
        {
          "@type": ["Product", "Thing"],
          name: "Knit jumper",
          brand: "Arket",
          url: "https://www.arket.com/knit",
          offers: { price: 59, priceCurrency: "GBP" },
        },
      ],
    })}</script>`;
    const meta = parseProductMeta(html, "https://www.arket.com/knit");
    assert.equal(meta.title, "Knit jumper");
    assert.equal(meta.brand, "Arket");
    assert.equal(meta.canonicalUrl, "https://www.arket.com/knit");
    assert.equal(meta.retailerDomain, "arket.com");
    assert.equal(metaHasPriceLeak(meta), false);
  });

  it("falls back to OpenGraph, Twitter, then the title tag", () => {
    const og = parseProductMeta(
      `<meta property="og:title" content="Linen shirt">
       <meta property="og:site_name" content="Zalando">
       <meta property="og:url" content="https://www.zalando.de/linen-shirt.html">
       <meta property="product:price:amount" content="39.95">
       <title>Ignored title</title>`,
      "https://www.zalando.de/linen-shirt.html",
    );
    assert.deepEqual(og, {
      title: "Linen shirt",
      brand: "Zalando",
      canonicalUrl: "https://www.zalando.de/linen-shirt.html",
      retailerDomain: "zalando.de",
    });
    assert.equal(JSON.stringify(og).includes("39.95"), false);

    const twitter = parseProductMeta(
      `<meta name="twitter:title" content="Denim jacket"><title>Fallback</title>`,
      "https://www.zara.com/jacket",
    );
    assert.equal(twitter.title, "Denim jacket");
    assert.equal(twitter.retailerDomain, "zara.com");

    const titled = parseProductMeta(`<title>  Cotton tee &amp; more  </title>`, "https://shop.example/tee");
    assert.equal(titled.title, "Cotton tee & more");
    assert.equal(titled.canonicalUrl, "https://shop.example/tee");
  });

  it("never returns price keys even when the page is only price markup", () => {
    const meta = parseProductMeta(
      `<meta property="og:price:amount" content="10">
       <meta property="product:price:currency" content="USD">
       <span itemprop="price">10.00</span>`,
      PAGE,
    );
    assert.deepEqual(Object.keys(meta).sort(), ["brand", "canonicalUrl", "retailerDomain", "title"]);
    assert.equal(metaHasPriceLeak(meta), false);
    assert.equal(meta.title, null);
  });
});

describe("fetchProductMeta", () => {
  it("fetches HTML through the safe fetcher and parses it", async () => {
    const meta = await fetchProductMeta(PAGE, {
      lookup: async () => ["93.184.216.34"],
      fetch: (async () =>
        new Response(
          `<script type="application/ld+json">{"@type":"Product","name":"Coat","brand":"COS","offers":{"price":"80"}}</script>`,
          { status: 200, headers: { "content-type": "text/html" } },
        )) as typeof fetch,
    });
    assert.equal(meta.title, "Coat");
    assert.equal(meta.brand, "COS");
    assert.equal(metaHasPriceLeak(meta), false);
    assert.equal(JSON.stringify(meta).includes("80"), false);
  });
});
