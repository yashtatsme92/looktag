import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { handleParseLink } from "./parse-link.ts";
import { createParseLinkLimiter } from "../../lib/ai/parse-link-limit.ts";
import { SafeFetchError } from "../../lib/net/safe-fetch.ts";

const user = { id: "user-a", email: "creator@example.com", emailVerified: true };

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("https://thelooktag.com/api/v1/looks/parse-link", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("POST /api/v1/looks/parse-link", () => {
  it("returns 401 when nobody is signed in", async () => {
    const response = await handleParseLink(post({ url: "https://www.cos.com/coat" }), {
      readUser: async () => null,
      fetchMeta: async () => {
        throw new Error("should not fetch");
      },
    });
    assert.equal(response.status, 401);
  });

  it("returns 403 for a signed-in account that still needs a username", async () => {
    const response = await handleParseLink(post({ url: "https://www.cos.com/coat" }), {
      readUser: async () => user,
      isAdmin: async () => false,
      assertCreator: async () => {
        throw new Error("Pick a username first.");
      },
      fetchMeta: async () => {
        throw new Error("should not fetch");
      },
    });
    assert.equal(response.status, 403);
  });

  it("lets an admin parse a link and never returns price fields", async () => {
    const response = await handleParseLink(post({ url: "https://www.cos.com/coat" }), {
      readUser: async () => user,
      isAdmin: async () => true,
      allow: () => true,
      fetchMeta: async () => ({
        title: "Coat",
        brand: "COS",
        canonicalUrl: "https://www.cos.com/coat",
        retailerDomain: "cos.com",
      }),
    });
    assert.equal(response.status, 200);
    const body = (await response.json()) as Record<string, unknown>;
    assert.deepEqual(body, {
      title: "Coat",
      brand: "COS",
      canonicalUrl: "https://www.cos.com/coat",
      retailerDomain: "cos.com",
    });
    assert.equal("price" in body, false);
  });

  it("rate-limits a creator after 30 requests in a minute", async () => {
    const limiter = createParseLinkLimiter();
    const deps = {
      readUser: async () => user,
      isAdmin: async () => false,
      assertCreator: async () => undefined,
      allow: (userId: string) => limiter.allow(userId),
      fetchMeta: async () => ({
        title: "Coat",
        brand: "COS",
        canonicalUrl: "https://www.cos.com/coat",
        retailerDomain: "cos.com",
      }),
    };
    for (let n = 0; n < 30; n += 1) {
      const ok = await handleParseLink(post({ url: "https://www.cos.com/coat" }), deps);
      assert.equal(ok.status, 200);
    }
    const blocked = await handleParseLink(post({ url: "https://www.cos.com/coat" }), deps);
    assert.equal(blocked.status, 429);
  });

  it("maps SSRF blocks to 400", async () => {
    const response = await handleParseLink(post({ url: "https://127.0.0.1/admin" }), {
      readUser: async () => user,
      isAdmin: async () => true,
      allow: () => true,
      fetchMeta: async () => {
        throw new SafeFetchError("blocked_host", "Host is not allowed");
      },
    });
    assert.equal(response.status, 400);
  });
});
