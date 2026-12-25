import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_ADMIN_EMAIL } from "../admin/access.ts";
import { parseProfileFields } from "./profile.ts";

describe("parseProfileFields", () => {
  it("keeps the name, handle, email, and city from registration", () => {
    const parsed = parseProfileFields({
      name: " Ada ",
      email: "Ada@Looktag.test",
      handle: "Ada-Looks",
      city: " Lisbon ",
      bio: " Tailoring on film. ",
    });
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.value.name, "Ada");
      assert.equal(parsed.value.email, "ada@looktag.test");
      assert.equal(parsed.value.handle, "ada-looks");
      assert.equal(parsed.value.city, "Lisbon");
      assert.equal(parsed.value.bio, "Tailoring on film.");
      assert.equal(parsed.value.newPassword, "");
    }
  });

  it("maps the admin alias", () => {
    const parsed = parseProfileFields({ name: "Admin", email: "admin", handle: "ada-admin" });
    assert.equal(parsed.ok, true);
    if (parsed.ok) assert.equal(parsed.value.email, DEFAULT_ADMIN_EMAIL);
  });

  it("rejects a blank name or a bad email", () => {
    assert.equal(parseProfileFields({ name: "A", email: "a@b.co", handle: "ada" }).ok, false);
    assert.equal(parseProfileFields({ name: "Ada", email: "not-an-email", handle: "ada" }).ok, false);
  });

  it("rejects a reserved or invalid handle", () => {
    assert.equal(parseProfileFields({ name: "Ada", email: "ada@x.co", handle: "admin" }).ok, false);
    assert.equal(parseProfileFields({ name: "Ada", email: "ada@x.co", handle: "a" }).ok, false);
    assert.equal(parseProfileFields({ name: "Ada", email: "ada@x.co", handle: "Ada Looks!" }).ok, false);
  });

  it("keeps an optional site and Instagram handle", () => {
    const parsed = parseProfileFields({
      name: "Maya",
      email: "maya@looktag.test",
      handle: "maya",
      link: "mayaverma.studio",
      instagram: "https://instagram.com/Maya.Verma",
    });
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.value.link, "https://mayaverma.studio/");
      assert.equal(parsed.value.instagram, "maya.verma");
    }
    assert.equal(
      parseProfileFields({ name: "Maya", email: "maya@looktag.test", handle: "maya", link: "javascript:alert(1)" }).ok,
      false,
    );
    assert.equal(
      parseProfileFields({ name: "Maya", email: "maya@looktag.test", handle: "maya", instagram: "https://instagram.com/p/abc" }).ok,
      false,
    );
  });

  it("requires eight characters when a new password is set", () => {
    assert.equal(
      parseProfileFields({ name: "Ada", email: "ada@x.co", handle: "ada", newPassword: "short" }).ok,
      false,
    );
    const parsed = parseProfileFields({
      name: "Ada",
      email: "ada@x.co",
      handle: "ada",
      newPassword: "password1",
    });
    assert.equal(parsed.ok, true);
  });
});
