import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BOOT_CROSSFADE_MS,
  BOOT_FEED_READY_EVENT,
  BOOT_MAX_WAIT_MS,
  BOOT_MIN_ANIMATION_MS,
  BOOT_ROUTE_READY_EVENT,
  BOOT_SKIP_KEY,
  BOOT_STATIC_FINISH_EVENT,
  earlySharePathExpression,
  isSharePath,
} from "./boot.ts";

describe("isSharePath", () => {
  it("skips the opening splash on look, house, and collection permalinks", () => {
    assert.equal(isSharePath("/looks/seed-sunday-coat"), true);
    assert.equal(isSharePath("/echo/seed-sunday-coat"), true);
    assert.equal(isSharePath("/creators/seed-maya-chen"), true);
    assert.equal(isSharePath("/houses/label-atelier-noir"), true);
    assert.equal(isSharePath("/houses/label-atelier-noir/kinkistyles"), true);
    assert.equal(isSharePath("/maya-chen"), true);
    assert.equal(isSharePath("/design.x"), true);
    assert.equal(isSharePath("/@maya-chen"), true);
    assert.equal(isSharePath("/editorial"), true);
  });

  it("plays the splash on app chrome routes", () => {
    assert.equal(isSharePath("/"), false);
    assert.equal(isSharePath("/create"), false);
    assert.equal(isSharePath("/login"), false);
    assert.equal(isSharePath("/rank"), false);
    assert.equal(isSharePath("/houses"), false);
    assert.equal(isSharePath("/looks"), false);
    assert.equal(isSharePath("/admin/studio"), false);
    assert.equal(isSharePath("/about"), false);
    assert.equal(isSharePath("/robots.txt"), false);
    assert.equal(isSharePath("/@maya-chen/edit"), false);
  });

  it("the pre-hydration splash check matches isSharePath", () => {
    const matches = new Function("p", `return ${earlySharePathExpression()};`) as (pathname: string) => boolean;
    for (const pathname of [
      "/looks/seed-sunday-coat",
      "/echo/seed-sunday-coat",
      "/creators/seed-maya-chen",
      "/houses/label-atelier-noir",
      "/houses/label-atelier-noir/kinkistyles",
      "/maya-chen",
      "/design.x",
      "/me.x",
      "/wp-login.php",
      "/does-not-exist-visual-test",
      "/@maya-chen",
      "/editorial",
      "/",
      "/create",
      "/login",
      "/about",
      "/account-deletion",
      "/robots.txt",
      "/sitemap.xml",
      "/llms.txt",
      "/admin/studio",
      "/@maya-chen/edit",
      "/maya-chen?source=feed",
      "/looks/seed-sunday-coat?x=1",
    ]) {
      assert.equal(matches(pathname), isSharePath(pathname), pathname);
    }
  });
});

describe("boot timing", () => {
  it("waits for feed readiness after one animation cycle, with a 10-second cap", () => {
    assert.equal(BOOT_MIN_ANIMATION_MS, 1250);
    assert.equal(BOOT_MAX_WAIT_MS, 10_000);
    assert.equal(BOOT_CROSSFADE_MS, 150);
    assert.equal(BOOT_FEED_READY_EVENT, "looktag:feed-ready");
    assert.equal(BOOT_ROUTE_READY_EVENT, "looktag:route-ready");
    assert.equal(BOOT_STATIC_FINISH_EVENT, "looktag:finish-boot");
    assert.equal(BOOT_SKIP_KEY, "looktag-boot-v1");
  });
});
