import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AUTH_COOKIES_TO_CLEAR, clearedAuthCookieHeaders } from "./clear-auth-cookies.ts";

describe("cleared auth cookies", () => {
  it("expires every Looktag auth cookie", () => {
    const headers = clearedAuthCookieHeaders();
    assert.equal(headers.length, AUTH_COOKIES_TO_CLEAR.length);
    for (const name of AUTH_COOKIES_TO_CLEAR) {
      const match = headers.find((cookie) => cookie.startsWith(`${name}=`));
      assert.ok(match, name);
      assert.match(match, /Max-Age=0/);
      assert.match(match, /Path=\//);
      assert.match(match, /Secure/);
    }
  });
});
