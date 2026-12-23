import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  handleInsights,
  handleShopOut,
  isBotUserAgent,
  parseSurface,
  resolveShopDestination,
  safeShopUrl,
  SHOP_CLICKS_METRIC,
  validViewInput,
  viewerRegion,
  type ShopClickRow,
  type ShopOutDeps,
} from "./shop-clicks.ts";

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";

function tag(overrides: Record<string, unknown> = {}) {
  return { id: "p1", name: "Wool coat", brand: "COS", url: "https://www.cos.com/coat", retailerId: "cos", x: 0, y: 0, ...overrides };
}

function deps(tags: unknown[], extra: Partial<ShopOutDeps> = {}) {
  const clicks: ShopClickRow[] = [];
  const metrics: Array<{ name: string; attributes: Record<string, string> }> = [];
  const value: ShopOutDeps = {
    loadLook: async (lookId) => (lookId === "look1" ? { user_id: "creator", tags_json: JSON.stringify(tags) } : null),
    recordClick: async (row) => {
      clicks.push(row);
    },
    recordMetric: (name, _value, attributes) => metrics.push({ name, attributes }),
    logError: () => undefined,
    ...extra,
  };
  return { value, clicks, metrics };
}

const req = (path: string, headers: Record<string, string> = { "user-agent": UA }) =>
  new Request(`https://thelooktag.com${path}`, { headers });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("safeShopUrl", () => {
  it("accepts only absolute http(s) URLs", () => {
    assert.equal(safeShopUrl("https://zara.com/x"), "https://zara.com/x");
    assert.equal(safeShopUrl("http://zara.com/x"), "http://zara.com/x");
    for (const bad of ["javascript:alert(1)", "//evil.com/x", "/out/x", "data:text/html,hi", "ftp://x.com", "https://user:pw@x.com", "", null]) {
      assert.equal(safeShopUrl(bad), null, String(bad));
    }
  });
});

describe("helpers", () => {
  it("bounds surface and region", () => {
    assert.equal(parseSurface("drawer"), "drawer");
    assert.equal(parseSurface("profile"), "profile");
    assert.equal(parseSurface("evil"), "look_page");
    assert.equal(parseSurface(null), "look_page");
    assert.equal(viewerRegion("de"), "DE");
    assert.equal(viewerRegion("XX"), "unknown");
    assert.equal(viewerRegion("<script>"), "unknown");
  });
  it("flags bots and empty user agents", () => {
    assert.equal(isBotUserAgent(UA), false);
    assert.equal(isBotUserAgent("Googlebot/2.1"), true);
    assert.equal(isBotUserAgent("curl/8.0"), true);
    assert.equal(isBotUserAgent(""), true);
  });
  it("validates view input", () => {
    assert.equal(validViewInput({ lookId: "look1", sessionId: "a".repeat(36) }), true);
    assert.equal(validViewInput({ lookId: "look 1", sessionId: "a".repeat(36) }), false);
    assert.equal(validViewInput({ lookId: "look1", sessionId: "short" }), false);
  });
  it("only honours a requested URL that is stored on the piece", () => {
    const piece = tag({ offers: [{ id: "o1", url: "https://zalando.de/a", retailerId: "zalando", price: "" }], url: "" });
    assert.equal(resolveShopDestination(piece as never, "https://zalando.de/a"), "https://zalando.de/a");
    assert.equal(resolveShopDestination(piece as never, "https://evil.example/a"), "https://zalando.de/a");
    assert.equal(resolveShopDestination(tag({ url: "javascript:alert(1)" }) as never), null);
  });
});

describe("handleShopOut", () => {
  it("302s to the stored URL with no-store and records the click + metric", async () => {
    const d = deps([tag()]);
    const res = await handleShopOut(req("/out/piece/look1/p1?surface=drawer"), { lookId: "look1", pieceId: "p1" }, d.value);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "https://www.cos.com/coat");
    assert.match(res.headers.get("cache-control") ?? "", /no-store/);
    await flush();
    assert.equal(d.clicks.length, 1);
    assert.deepEqual(
      { surface: d.clicks[0].surface, retailer: d.clicks[0].retailerDomain, creator: d.clicks[0].creatorUserId },
      { surface: "drawer", retailer: "cos.com", creator: "creator" },
    );
    assert.equal(d.metrics[0].name, SHOP_CLICKS_METRIC);
    assert.deepEqual(d.metrics[0].attributes, { retailer_domain: "cos.com", region: "unknown", surface: "drawer" });
  });

  it("never redirects to a query-supplied URL", async () => {
    const d = deps([tag()]);
    const res = await handleShopOut(
      req("/out/piece/look1/p1?to=https%3A%2F%2Fevil.example%2F&url=https%3A%2F%2Fevil.example%2F"),
      { lookId: "look1", pieceId: "p1" },
      d.value,
    );
    assert.equal(res.headers.get("location"), "https://www.cos.com/coat");
  });

  it("404s for unknown/unpublished looks, unknown pieces and unsafe stored URLs", async () => {
    const d = deps([tag(), tag({ id: "bad", url: "javascript:alert(1)" }), tag({ id: "rel", url: "//evil.com" })]);
    for (const [lookId, pieceId] of [["nope", "p1"], ["look1", "zzz"], ["look1", "bad"], ["look1", "rel"], ["look1", "../x"]]) {
      const res = await handleShopOut(req("/out"), { lookId, pieceId }, d.value);
      assert.equal(res.status, 404, `${lookId}/${pieceId}`);
      assert.equal(res.headers.get("location"), null);
    }
    await flush();
    assert.equal(d.clicks.length, 0);
  });

  it("still redirects when the DB insert or telemetry throws", async () => {
    const d = deps([tag()], {
      recordClick: async () => {
        throw new Error("db down");
      },
      recordMetric: () => {
        throw new Error("otlp down");
      },
    });
    const res = await handleShopOut(req("/out/piece/look1/p1"), { lookId: "look1", pieceId: "p1" }, d.value);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "https://www.cos.com/coat");
    const sync = deps([tag()], {
      recordClick: () => {
        throw new Error("sync throw");
      },
    });
    const res2 = await handleShopOut(req("/out/piece/look1/p1"), { lookId: "look1", pieceId: "p1" }, sync.value);
    assert.equal(res2.status, 302);
    await flush();
  });

  it("skips only the DB insert when rate limited and still redirects", async () => {
    const d = deps([tag()], { allowRecord: () => false });
    const res = await handleShopOut(req("/out/piece/look1/p1"), { lookId: "look1", pieceId: "p1" }, d.value);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "https://www.cos.com/coat");
    await flush();
    assert.equal(d.clicks.length, 0);
  });

  it("skips recording for bots but still redirects", async () => {
    const d = deps([tag()]);
    const res = await handleShopOut(req("/out/piece/look1/p1", { "user-agent": "Googlebot/2.1" }), { lookId: "look1", pieceId: "p1" }, d.value);
    assert.equal(res.status, 302);
    await flush();
    assert.equal(d.clicks.length, 0);
    assert.equal(d.metrics.length, 0);
  });
});

describe("handleInsights", () => {
  it("401s without a user and scopes reads to the caller", async () => {
    const asked: string[] = [];
    const read = async (userId: string) => {
      asked.push(userId);
      return { totalViews: 1, totalShopClicks: 2, looks: [], pieces: [] };
    };
    const unauth = await handleInsights(new Request("https://x/api"), { readUser: async () => null, read });
    assert.equal(unauth.status, 401);
    assert.equal(asked.length, 0);
    const ok = await handleInsights(new Request("https://x/api"), { readUser: async () => ({ id: "u1" }), read });
    assert.equal(ok.status, 200);
    assert.deepEqual(asked, ["u1"]);
    assert.equal(ok.headers.get("cache-control"), "no-store");
  });
});
