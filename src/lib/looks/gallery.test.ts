import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assembleGallery, galleryGesture, parseGalleryJson, type StoredGallerySlide } from "./gallery.ts";
import type { StoredLookImages } from "./image-variants.ts";

function stored(prefix: string): StoredLookImages {
  return { hash: prefix, prefix, width: 30, height: 40, files: [] };
}

function slide(id: string, prefix = id): StoredGallerySlide {
  return { id, imageSrc: `/${id}.jpg`, variants: stored(prefix), crop: { x: 0, y: 0, w: 1, h: 1 } };
}

describe("look gallery", () => {
  it("parses empty and drops malformed rows", () => {
    assert.deepEqual(parseGalleryJson(null), []);
    assert.deepEqual(parseGalleryJson("[]"), []);
    assert.equal(parseGalleryJson("[{\"id\":\"ok\",\"imageSrc\":\"/a.jpg\"},{\"id\":\"../x\",\"imageSrc\":\"/b.jpg\"}]").length, 1);
  });

  it("reorders, removes, and refuses a sixth extra", () => {
    const current = [slide("a"), slide("b"), slide("c")];
    const next = assembleGallery({
      current,
      requested: [{ id: "c" }, { id: "a" }],
      hero: { imageSrc: "/cover.jpg", variants: stored("hero") },
      pinCount: 0,
    });
    assert.deepEqual(next.slides.map((item) => item.id), ["c", "a"]);
    assert.deepEqual(next.removed.map((item) => item.id), ["b"]);
    assert.throws(
      () => assembleGallery({
        current,
        requested: [slide("1"), slide("2"), slide("3"), slide("4"), slide("5"), slide("6")].map((item) => ({ stored: item })),
        hero: { imageSrc: "/cover.jpg", variants: stored("hero") },
        pinCount: 0,
      }),
      /6 photos/,
    );
  });

  it("swaps the cover without new keys and requires a pin choice", () => {
    const current = [slide("a", "slide-a")];
    const hero = { imageSrc: "/cover.jpg", variants: stored("hero") };
    assert.throws(
      () => assembleGallery({ current, requested: [{ id: "a" }], hero, heroSlideId: "a", pinCount: 2 }),
      /Pins are placed/,
    );
    const moved = assembleGallery({
      current,
      requested: [{ id: "a" }],
      hero,
      heroSlideId: "a",
      pins: "move",
      pinCount: 2,
    });
    assert.equal(moved.hero.variants?.prefix, "slide-a");
    assert.equal(moved.slides[0]?.variants?.prefix, "hero");
    assert.equal(moved.slides[0]?.id, "a");
    assert.equal(moved.clearPins, false);
    assert.equal(moved.removed.length, 0);
    const cleared = assembleGallery({
      current,
      requested: [{ id: "a" }],
      hero,
      heroSlideId: "a",
      pins: "clear",
      pinCount: 2,
    });
    assert.equal(cleared.clearPins, true);
  });

  it("steps pins only from the piece card or arrows while a pin is open", () => {
    const base = { slide: 0, slideCount: 4 };
    assert.equal(galleryGesture({ ...base, spotlight: true, key: "ArrowRight" }).action, "step-pin");
    assert.equal(galleryGesture({ ...base, spotlight: true, pointer: "piece", dx: -60 }).action, "step-pin");
    const photo = galleryGesture({ ...base, spotlight: true, pointer: "photo", dx: -60 });
    assert.equal(photo.action, "change-slide");
    assert.equal(photo.slide, 1);
    assert.equal(photo.clearSpotlight, true);
    const idle = galleryGesture({ ...base, spotlight: false, key: "ArrowLeft", slide: 2 });
    assert.equal(idle.action, "change-slide");
    assert.equal(idle.slide, 1);
    assert.equal(galleryGesture({ ...base, spotlight: false, key: "ArrowLeft" }).action, "none");
    assert.equal(galleryGesture({ ...base, spotlight: false, pointer: "photo", dx: 10 }).action, "none");
  });
});
