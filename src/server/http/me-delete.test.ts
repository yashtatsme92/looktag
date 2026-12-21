import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { handleDeleteMe } from "./me-delete.ts";
import { AUTH_COOKIES_TO_CLEAR } from "../../lib/auth/clear-auth-cookies.ts";

const user = { id: "user-a", email: "a@example.com", emailVerified: true };

describe("DELETE /api/v1/me", () => {
  it("returns 401 when nobody is signed in", async () => {
    const response = await handleDeleteMe(new Request("https://thelooktag.com/api/v1/me", { method: "DELETE" }), {
      readUser: async () => null,
      deleteAccount: async () => {
        throw new Error("should not delete");
      },
    });
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: "Unauthorized" });
  });

  it("returns 403 for a cross-site cookie request", async () => {
    const response = await handleDeleteMe(
      new Request("https://thelooktag.com/api/v1/me", {
        method: "DELETE",
        headers: { "sec-fetch-site": "cross-site" },
      }),
      {
        readUser: async () => user,
        deleteAccount: async () => {
          throw new Error("should not delete");
        },
      },
    );
    assert.equal(response.status, 403);
  });

  it("deletes the signed-in account and clears auth cookies", async () => {
    let deleted: string | null = null;
    const response = await handleDeleteMe(
      new Request("https://thelooktag.com/api/v1/me", {
        method: "DELETE",
        headers: { authorization: "Bearer native-token" },
      }),
      {
        readUser: async () => user,
        deleteAccount: async (signedIn) => {
          deleted = signedIn.id;
        },
      },
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { deleted: true });
    assert.equal(deleted, "user-a");
    const cookies = response.headers.getSetCookie();
    for (const name of AUTH_COOKIES_TO_CLEAR) {
      assert.equal(
        cookies.some((cookie) => cookie.startsWith(`${name}=`) && cookie.includes("Max-Age=0")),
        true,
        name,
      );
    }
  });

  it("accepts a same-origin cookie session", async () => {
    const response = await handleDeleteMe(
      new Request("https://thelooktag.com/api/v1/me", {
        method: "DELETE",
        headers: { "sec-fetch-site": "same-origin", cookie: "__Host-grok-auth.session_token=abc" },
      }),
      {
        readUser: async () => user,
        deleteAccount: async () => undefined,
      },
    );
    assert.equal(response.status, 200);
  });
});
