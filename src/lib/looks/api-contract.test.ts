import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getLookRequestSchema,
  getLookResponseSchema,
  LOOKS_PAGE_LIMIT_DEFAULT,
  listLooksPageResponseSchema,
  listLooksRequestSchema,
  listLooksResponseSchema,
  lookIdSchema,
  looksListIsPaged,
  looksPageLimit,
  echoResponseSchema,
} from "./api-contract.ts";

const look = {
  id: "seed-sunday-coat",
  userId: "editorial",
  title: "Sunday Coat",
  caption: "",
  creator: "Maya Chen",
  imageSrc: "/looks/sunday-coat.webp",
  createdAt: 1,
  updatedAt: 1,
  tags: [],
};

describe("looks API contracts", () => {
  it("accepts requests for the feed and valid seeded or UUID look ids", () => {
    assert.deepEqual(listLooksRequestSchema.parse({}), {});
    assert.equal(looksListIsPaged(listLooksRequestSchema.parse({})), false);
    assert.equal(looksPageLimit(listLooksRequestSchema.parse({})), LOOKS_PAGE_LIMIT_DEFAULT);
    assert.equal(LOOKS_PAGE_LIMIT_DEFAULT, 24);
    assert.equal(getLookRequestSchema.parse({ id: look.id }).id, look.id);
    assert.equal(lookIdSchema.parse("c7f779b6-2e6a-4fb9-96a1-bdb3e71652f2"), "c7f779b6-2e6a-4fb9-96a1-bdb3e71652f2");
  });

  it("rejects malformed look ids", () => {
    assert.equal(lookIdSchema.safeParse("").success, false);
    assert.equal(lookIdSchema.safeParse("../private").success, false);
    assert.equal(lookIdSchema.safeParse("x".repeat(129)).success, false);
  });

  it("validates the feed and detail response shapes", () => {
    assert.deepEqual(listLooksResponseSchema.parse([look]), [look]);
    assert.deepEqual(getLookResponseSchema.parse(look), look);
    const withHandle = { ...look, creatorHandle: "maya-chen" };
    assert.deepEqual(listLooksResponseSchema.parse([withHandle]), [withHandle]);
    assert.deepEqual(getLookResponseSchema.parse(withHandle), withHandle);
    assert.equal(listLooksResponseSchema.safeParse([{ ...look, title: 1 }]).success, false);
  });

  it("bounds limit and defaults the page size only for a paged request", () => {
    assert.equal(listLooksRequestSchema.parse({ limit: "2" }).limit, 2);
    assert.equal(listLooksRequestSchema.parse({ limit: "1" }).limit, 1);
    assert.equal(listLooksRequestSchema.parse({ limit: "50" }).limit, 50);
    assert.equal(listLooksRequestSchema.safeParse({ limit: "0" }).success, false);
    assert.equal(listLooksRequestSchema.safeParse({ limit: "51" }).success, false);
    assert.equal(listLooksRequestSchema.safeParse({ limit: "1.5" }).success, false);
    assert.equal(listLooksRequestSchema.safeParse({ limit: "nope" }).success, false);
    const paged = listLooksRequestSchema.parse({ cursor: "abc" });
    assert.equal(paged.limit, undefined);
    assert.equal(looksPageLimit(paged), 24);
    assert.equal(looksListIsPaged(paged), true);
    assert.equal(
      listLooksPageResponseSchema.parse({ items: [look], nextCursor: null }).nextCursor,
      null,
    );
  });

  it("accepts the Echo response contract without pins or prices", () => {
    const { tags: _tags, ...card } = look;
    const payload = {
      source: card,
      matches: [{ look: card, score: 40, why: "Same piece", signals: [{ kind: "piece", weight: 40, label: "Same piece" }] }],
      isSparse: true,
      isEmpty: false,
      version: "echo-v1" as const,
    };
    assert.equal(echoResponseSchema.parse(payload).version, "echo-v1");
    assert.equal("tags" in echoResponseSchema.parse(payload).matches[0]!.look, false);
  });
});
