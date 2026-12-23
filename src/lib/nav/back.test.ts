import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyLookOriginScroll,
  captureLookOrigin,
  classifyLookOrigin,
  consumeLookRestore,
  homeTabFromLocation,
  inAppHistoryIndex,
  isLookRestorePending,
  leaveEditMode,
  leaveLookDetail,
  markEditOpenedFromLook,
  markLookRestorePending,
  readLookOrigin,
  resolveLookBackAction,
  shouldUseHistoryBack,
  youPaneFromLocation,
} from "./back.ts";

function memory() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe("in-app back", () => {
  it("reads the router history index", () => {
    assert.equal(inAppHistoryIndex({ __TSR_index: 2 }), 2);
    assert.equal(inAppHistoryIndex({ __TSR_index: 0 }), 0);
    assert.equal(inAppHistoryIndex(null), null);
    assert.equal(inAppHistoryIndex({}), null);
  });

  it("uses history only after an in-app step", () => {
    assert.equal(shouldUseHistoryBack({ __TSR_index: 1 }), true);
    assert.equal(shouldUseHistoryBack({ __TSR_index: 0 }), false);
  });

  it("does not treat an outside referrer as an in-app back", () => {
    assert.equal(shouldUseHistoryBack(null), false);
    assert.equal(shouldUseHistoryBack({ url: "https://example.com" }), false);
  });

  it("pops back to the look instead of stacking another view", () => {
    const store = memory();
    markEditOpenedFromLook("look-1", store);
    assert.equal(leaveEditMode({ __TSR_index: 1 }, "look-1", store), "back");
    assert.equal(leaveEditMode({ __TSR_index: 1 }, "look-1", store), "replace");
  });

  it("replaces a direct edit visit so Back cannot return to the editor", () => {
    const store = memory();
    markEditOpenedFromLook("look-1", store);
    assert.equal(leaveEditMode({ __TSR_index: 0 }, "look-1", store), "replace");
    assert.equal(leaveEditMode({ __TSR_index: 2 }, "look-1", store), "replace");
  });
});

describe("look origin classification", () => {
  it("names every stay-on-look origin", () => {
    assert.equal(classifyLookOrigin("/"), "for-you");
    assert.equal(classifyLookOrigin("/", "?tab=following"), "following");
    assert.equal(classifyLookOrigin("/maya-chen"), "creator");
    assert.equal(classifyLookOrigin("/creators/seed-maya-chen"), "creator");
    assert.equal(classifyLookOrigin("/houses"), "houses");
    assert.equal(classifyLookOrigin("/houses/label-atelier-noir"), "houses");
    assert.equal(classifyLookOrigin("/login"), "you-saved");
    assert.equal(classifyLookOrigin("/login", "?pane=drafts"), "you-drafts");
    assert.equal(classifyLookOrigin("/echo/seed-sunday-coat"), "echo");
    assert.equal(classifyLookOrigin("/looks/seed-sunday-coat", "?echo=1"), "echo");
    assert.equal(classifyLookOrigin("/", "", "#echo:seed-sunday-coat"), "echo");
  });

  it("reads home tab and You pane from the URL", () => {
    assert.equal(homeTabFromLocation("/", "", ""), "feed");
    assert.equal(homeTabFromLocation("/", "?tab=following", ""), "following");
    assert.equal(homeTabFromLocation("/", "", "#echo:seed-sunday-coat"), null);
    assert.equal(youPaneFromLocation("/login", ""), "saved");
    assert.equal(youPaneFromLocation("/login", "?pane=drafts"), "drafts");
    assert.equal(youPaneFromLocation("/", ""), null);
  });
});

describe("look origin capture and restore", () => {
  it("stores the origin href, tab, pane, and scroll", () => {
    const store = memory();
    const snapshot = captureLookOrigin(
      {
        pathname: "/",
        search: "?tab=following",
        hash: "",
        tileId: "seed-sunday-coat",
        scroll: { scrollY: 840, mainScroll: 12, feedScroll: 1662 },
      },
      store,
    );
    assert.equal(snapshot.kind, "following");
    assert.equal(snapshot.homeTab, "following");
    assert.equal(snapshot.href, "/?tab=following");
    assert.equal(readLookOrigin(store)?.tileId, "seed-sunday-coat");
    assert.equal(readLookOrigin(store)?.feedScroll, 1662);
  });

  it("pops in-app history and marks restore, or replaces a deep link with Home", () => {
    const store = memory();
    captureLookOrigin(
      { pathname: "/maya-chen", scroll: { scrollY: 220, mainScroll: 0, feedScroll: null } },
      store,
    );
    let popped = 0;
    const historyNav: Array<Record<string, unknown>> = [];
    assert.equal(
      leaveLookDetail({
        historyState: { __TSR_index: 2 },
        router: { history: { back: () => { popped += 1; } } },
        navigate: (opts) => {
          historyNav.push(opts);
        },
        storage: store,
      }),
      "history",
    );
    assert.equal(popped, 1);
    assert.equal(isLookRestorePending(store), true);
    assert.equal(consumeLookRestore(store)?.pathname, "/maya-chen");
    assert.equal(isLookRestorePending(store), false);

    assert.equal(resolveLookBackAction({ __TSR_index: 0 }), "home");
    assert.equal(
      leaveLookDetail({
        historyState: { __TSR_index: 0 },
        router: { history: { back: () => { popped += 1; } } },
        navigate: (opts) => {
          historyNav.push(opts);
        },
        storage: store,
      }),
      "home",
    );
    assert.equal(popped, 1);
    assert.deepEqual(historyNav[0], { to: "/", search: {}, hash: "", replace: true, resetScroll: true });
    assert.equal(readLookOrigin(store), null);
  });

  it("does not restore a pending origin after a deep-link Back", () => {
    const store = memory();
    markLookRestorePending(store);
    leaveLookDetail({
      historyState: null,
      router: { history: { back: () => undefined } },
      navigate: () => undefined,
      storage: store,
    });
    assert.equal(consumeLookRestore(store), null);
  });

  it("writes saved scroll onto the origin surfaces", () => {
    const feed = { scrollTop: 0 };
    const main = { scrollTop: 0 };
    let windowY = 0;
    const doc = {
      defaultView: {
        scrollY: 0,
        scrollTo: (_x: number, y: number) => {
          windowY = y;
        },
      },
      getElementById: (id: string) => (id === "native-main" ? main : null),
      querySelector: () => feed,
    } as unknown as Document;
    applyLookOriginScroll(
      {
        href: "/",
        pathname: "/",
        search: "",
        hash: "",
        scrollY: 480,
        mainScroll: 16,
        feedScroll: 1108,
        tileId: null,
        kind: "for-you",
        youPane: null,
        homeTab: "feed",
      },
      doc,
    );
    assert.equal(feed.scrollTop, 1108);
    assert.equal(main.scrollTop, 16);
    assert.equal(windowY, 480);
  });
});
