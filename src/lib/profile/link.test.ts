import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { instagramHref, parseInstagramHandle, parseProfileLink, profileLinkLabel } from "./link.ts";

describe("parseProfileLink", () => {
  it("accepts https and upgrades a bare host", () => {
    assert.equal(parseProfileLink("").ok, true);
    const bare = parseProfileLink("MayaVerma.studio");
    assert.equal(bare.ok, true);
    if (bare.ok) assert.equal(bare.value, "https://mayaverma.studio/");
    const full = parseProfileLink("https://www.MayaVerma.studio/studio?utm=ig#x");
    assert.equal(full.ok, true);
    if (full.ok) assert.equal(full.value, "https://www.mayaverma.studio/studio?utm=ig");
  });

  it("rejects javascript, data, http, credentials, localhost, IPs, and long values", () => {
    for (const value of [
      "javascript:alert(1)",
      "data:text/html,hi",
      "http://mayaverma.studio",
      "https://user:pass@mayaverma.studio",
      "https://localhost/me",
      "https://127.0.0.1",
      "https://10.0.0.2/a",
      "https://[::1]/",
      `https://mayaverma.studio/${"a".repeat(200)}`,
    ]) {
      const parsed = parseProfileLink(value);
      assert.equal(parsed.ok, false, value);
    }
  });
});

describe("profileLinkLabel", () => {
  it("shows the host, and a short path", () => {
    assert.equal(profileLinkLabel("https://www.MayaVerma.studio/?utm=ig"), "mayaverma.studio");
    assert.equal(profileLinkLabel("https://mayaverma.studio/studio"), "mayaverma.studio/studio");
    assert.equal(profileLinkLabel("https://mayaverma.studio/a-very-long-path-name"), "mayaverma.studio");
  });
});

describe("parseInstagramHandle", () => {
  it("keeps a username and reads one out of a profile URL", () => {
    assert.deepEqual(parseInstagramHandle(""), { ok: true, value: "" });
    assert.deepEqual(parseInstagramHandle("@Maya.Verma"), { ok: true, value: "maya.verma" });
    assert.deepEqual(parseInstagramHandle("https://instagram.com/maya.verma/"), { ok: true, value: "maya.verma" });
    assert.equal(parseInstagramHandle("not a handle").ok, false);
    assert.equal(parseInstagramHandle("https://instagram.com/p/abc123").ok, false);
    assert.equal(instagramHref("maya.verma"), "https://www.instagram.com/maya.verma/");
  });
});
