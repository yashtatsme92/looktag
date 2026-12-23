import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { emptySelfProfile, isCreatorHandlePath, makeHandle, parseHandle, suggestHandle } from "./handle.ts";

describe("makeHandle", () => {
  it("builds a readable handle without embedding an id", () => {
    assert.equal(makeHandle("Test Creator", "userXX99ab"), "testcreator");
  });

  it("falls back when the name is empty", () => {
    const handle = makeHandle("   ", "abc123");
    assert.equal(handle, "creator");
    assert.equal(makeHandle("person@example.com", "abc123"), "creator");
  });
});

describe("suggestHandle", () => {
  it("slugs a name without a user suffix", () => {
    assert.equal(suggestHandle("Ada Lovelace"), "ada-lovelace");
  });
});

describe("parseHandle", () => {
  it("accepts a simple handle", () => {
    const parsed = parseHandle("@Ada-Looks");
    assert.equal(parsed.ok, true);
    if (parsed.ok) assert.equal(parsed.value, "ada-looks");
  });

  it("rejects reserved names", () => {
    assert.equal(parseHandle("login").ok, false);
    assert.equal(parseHandle("you").ok, false);
    assert.equal(parseHandle("og").ok, false);
  });

  it("enforces symbols, length and impersonation rules", () => {
    for (const handle of ["ab", "1abc", "abc-", "ab..cd", "support", "s.u.p.p.o.r.t", "f_u_c_k"]) {
      assert.equal(parseHandle(handle).ok, false, handle);
    }
    for (const handle of ["ada.looks", "ada_looks", "ada-looks"]) {
      assert.equal(parseHandle(handle).ok, true, handle);
    }
  });

  it("blocks every top-level static route segment", () => {
    const routesDir = path.join(import.meta.dirname, "../../routes");
    const segments = new Set<string>();
    for (const entry of readdirSync(routesDir, { withFileTypes: true })) {
      const segment = topRouteSegment(entry.name);
      if (segment) segments.add(segment);
    }
    assert.ok(segments.has("about"));
    assert.ok(segments.has("account-deletion"));
    assert.ok(segments.has("llms.txt"));
    assert.ok(segments.has("robots.txt"));
    assert.ok(segments.has("creators"));
    assert.ok(segments.has("og"));
    for (const segment of segments) {
      assert.equal(parseHandle(segment).ok, false, segment);
      assert.equal(isCreatorHandlePath(`/${segment}`), false, segment);
    }
  });
});

function topRouteSegment(name: string): string | null {
  if (name === "__root.tsx" || name === "index.tsx" || name.endsWith(".css")) return null;
  if (!name.includes(".")) return name.startsWith("$") || name.startsWith("@") ? null : name;
  if (name.startsWith("@") || name.startsWith("$")) return null;
  const noExt = name.replace(/\.(tsx|ts)$/, "");
  const literalDots = noExt.replace(/\[\.\]/g, "\u0000");
  const head = literalDots.split(/[._]/)[0]?.replace(/\u0000/g, ".") ?? "";
  if (!head || head.includes("$") || head.includes("{")) return null;
  return head;
}

describe("isCreatorHandlePath", () => {
  it("accepts root handles and the @ alias, not static routes", () => {
    assert.equal(isCreatorHandlePath("/maya-chen"), true);
    assert.equal(isCreatorHandlePath("/@maya-chen"), true);
    assert.equal(isCreatorHandlePath("/@maya-chen?source=feed"), true);
    assert.equal(isCreatorHandlePath("/editorial"), true);
    assert.equal(isCreatorHandlePath("/@maya-chen/edit"), false);
    assert.equal(isCreatorHandlePath("/"), false);
    for (const pathname of ["/", "/about", "/account-deletion", "/admin", "/create", "/creators", "/design", "/house", "/houses", "/impressum", "/login", "/looks", "/og", "/preview", "/privacy", "/rank", "/settings", "/terms", "/welcome", "/robots.txt", "/sitemap.xml", "/llms.txt"]) {
      assert.equal(isCreatorHandlePath(pathname), false, pathname);
    }
  });
});

describe("emptySelfProfile", () => {
  it("lets a new account open You before they publish a look", () => {
    const profile = emptySelfProfile({ userId: "user-1", displayName: "Ada", city: "Lisbon" });
    assert.equal(profile.creator.userId, "user-1");
    assert.equal(profile.creator.looks, 0);
    assert.equal(profile.looks.length, 0);
    assert.ok(profile.creator.handle.includes("ada"));
    assert.equal(profile.creator.city, "Lisbon");
    assert.equal(profile.creator.bio, "");
  });
});
