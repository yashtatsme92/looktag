import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { feedbackOkSchema } from "./feedback-api.ts";
import { colors, radii } from "./design.ts";
import { lookResponseSchema } from "./looks-api.ts";
import { listFollowsResponseSchema, listSavesResponseSchema, mergeGuestResponseSchema } from "./account-api.ts";
import { cheapestFrom } from "./offers.ts";
import { detectRetailer } from "./retailers.ts";

describe("shared contracts", () => {
  it("pins a look, a save, a follow, and a feedback success body", () => {
    const look = lookResponseSchema.parse({
      id: "seed-sunday-coat",
      userId: "editorial",
      title: "Sunday Coat",
      caption: "Camel wool.",
      creator: "Maya Chen",
      imageSrc: "/looks/sunday-coat.webp",
      createdAt: 1,
      updatedAt: 1,
      tags: [],
    });
    assert.equal(JSON.stringify(look), JSON.stringify({
      id: "seed-sunday-coat",
      userId: "editorial",
      title: "Sunday Coat",
      caption: "Camel wool.",
      creator: "Maya Chen",
      imageSrc: "/looks/sunday-coat.webp",
      createdAt: 1,
      updatedAt: 1,
      tags: [],
    }));
    const withGallery = lookResponseSchema.parse({
      ...look,
      gallery: [
        { id: "slide-2", imageSrc: "/looks/sunday-coat.webp" },
      ],
    });
    assert.equal(withGallery.gallery?.length, 1);
    assert.equal(
      lookResponseSchema.safeParse({
        ...look,
        gallery: Array.from({ length: 6 }, (_, index) => ({ id: `s${index}`, imageSrc: "/x.webp" })),
      }).success,
      false,
    );
    const saves = listSavesResponseSchema.parse({
      saves: [{ lookId: "seed-sunday-coat", createdAt: "2026-01-01T00:00:00.000Z" }],
    });
    assert.equal(saves.saves.length, 1);
    const follows = listFollowsResponseSchema.parse({
      creators: [{ userId: "creator-1", createdAt: "2026-01-01T00:00:00.000Z" }],
      houses: [{ labelId: "label-atelier-noir", createdAt: "2026-01-01T00:00:00.000Z" }],
    });
    assert.equal(follows.houses[0]?.labelId, "label-atelier-noir");
    const merged = mergeGuestResponseSchema.parse({ saves: ["seed-sunday-coat"], creators: [], houses: [] });
    assert.deepEqual(merged.saves, ["seed-sunday-coat"]);
    const feedback = feedbackOkSchema.parse({ ok: true, emailed: true, stored: true });
    assert.equal(JSON.stringify(feedback), '{"ok":true,"emailed":true,"stored":true}');
  });

  it("keeps offer math and design tokens free of React", () => {
    const cheap = cheapestFrom([
      { id: "a", url: "https://www.cos.com/a", price: "120", currency: "EUR", retailerId: "cos" },
      { id: "b", url: "https://www.zalando.de/b", price: "80", currency: "EUR", retailerId: "zalando" },
    ]);
    assert.equal(cheap?.retailerId, "zalando");
    assert.equal(detectRetailer("https://www.cos.com/en/product")?.id, "cos");
    assert.equal(colors.find((row) => row.token === "foreground")?.hex, "#111111");
    assert.equal(radii.find((row) => row.token === "radius-md")?.value, "12px");
  });
});
