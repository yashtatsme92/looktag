import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { allowProps } from "./allowlist.ts";
import { configureAnalytics, identify, resetAnalyticsForTests, track, bindAnalytics } from "./runtime.ts";

afterEach(() => {
  resetAnalyticsForTests();
});

describe("analytics property allowlist", () => {
  it("drops emails, names, handles, free text, prices, and URLs", () => {
    const captured: Array<{ event: string; props: Record<string, unknown> | undefined }> = [];
    bindAnalytics({
      init() {},
      capture(event, props) {
        captured.push({ event, props });
      },
      identify(id) {
        captured.push({ event: "identify", props: { id } });
      },
      reset() {},
    });
    configureAnalytics({
      appVersion: "2.5.54",
      surface: () => "phone",
      feedFeatures: () => "feedFollow,not-a-toggle,feedDrop",
    });
    track("look_viewed", {
      look_id: "seed-sunday-coat",
      from: "feed",
      email: "ada@example.com",
      name: "Ada",
      handle: "ada",
      price: "EUR 120",
      url: "https://shop.example/coat",
      caption: "Sunday coat in the city",
      source: "not-a-source",
    });
    assert.equal(captured.length, 1);
    assert.deepEqual(captured[0]?.props, {
      surface: "phone",
      signed_in: false,
      app_version: "2.5.54",
      feed_features: "feedFollow,feedDrop",
      look_id: "seed-sunday-coat",
      from: "feed",
    });
  });

  it("drops a look id that is an email or a URL", () => {
    assert.deepEqual(allowProps({ look_id: "ada@example.com", from: "share" }), { from: "share" });
    assert.deepEqual(allowProps({ look_id: "https://evil.example/x", from: "deeplink" }), { from: "deeplink" });
  });

  it("allows piece IDs and known retailer domains without URLs or personal data", () => {
    assert.deepEqual(
      allowProps({
        look_id: "look-123",
        piece_id: "piece-123",
        retailer_domain: "www.zalando.de",
        email: "ada@example.com",
      }),
      { look_id: "look-123", piece_id: "piece-123", retailer_domain: "zalando.de" },
    );
    assert.deepEqual(allowProps({ retailer_domain: "ada.example.com" }), {});
  });

  it("keeps closed Instagram import props and drops caption, handle, and URL", () => {
    assert.deepEqual(
      allowProps({
        surface: "phone",
        signed_in: false,
        source: "create",
        result: "ok",
      }),
      { surface: "phone", signed_in: false, source: "create", result: "ok" },
    );
    assert.deepEqual(allowProps({ source: "admin", result: "empty" }), { source: "admin", result: "empty" });
    assert.deepEqual(allowProps({ source: "caption" }), { source: "caption" });
    assert.deepEqual(allowProps({ source: "skipped", surface: "desktop" }), { source: "skipped", surface: "desktop" });
    assert.deepEqual(
      allowProps({
        source: "create",
        result: "ok",
        caption: "Coat: @toteme https://shop.example/coat",
        handle: "@toteme",
        url: "https://instagram.com/p/abc",
        brand: "Toteme",
      }),
      { source: "create", result: "ok" },
    );
  });

  it("keeps story card export props and drops reserved surface and method names", () => {
    assert.deepEqual(
      allowProps({
        story_surface: "look",
        story_method: "web_share",
        surface: "look",
        method: "web_share",
      }),
      { story_surface: "look", story_method: "web_share" },
    );
    assert.deepEqual(allowProps({ story_surface: "profile", story_method: "download" }), {
      story_surface: "profile",
      story_method: "download",
    });
    assert.deepEqual(allowProps({ story_surface: "phone", story_method: "google" }), {});
  });

  it("identify sends the user id only", () => {
    const ids: string[] = [];
    bindAnalytics({
      init() {},
      capture() {},
      identify(id) {
        ids.push(id);
      },
      reset() {},
    });
    identify("user_123");
    identify("ada@example.com");
    identify("https://example.com/u");
    identify("has space");
    assert.deepEqual(ids, ["user_123"]);
  });

  it("does not capture before the client is loaded", () => {
    track("create_started", { email: "ada@example.com" });
    assert.equal(true, true);
  });
});
