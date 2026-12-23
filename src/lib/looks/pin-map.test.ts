import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  clampPin,
  coverLayout,
  focusPosY,
  COVER_POS_Y,
  framePercentToImage,
  imagePercentToFrame,
  inFrame,
  keepPinInsideCrop,
  mapCropPercentToImage,
  nudgePinInside,
  pinAtVisibleCentre,
  pinInCrop,
  visibleCropCentre,
} from "./pin-map.ts";
import { visibleCrop } from "./crop.ts";
import { centeredCrop } from "./crop.ts";

describe("coverLayout", () => {
  it("crops the sides when the photo is wider than the frame", () => {
    const layout = coverLayout({ frameW: 100, frameH: 200, imgW: 300, imgH: 400 });
    assert.equal(layout.renderH, 200);
    assert.ok(layout.renderW > 100);
    assert.equal(layout.offsetY, 0);
    assert.ok(layout.offsetX < 0);
  });

  it("crops top and bottom when the frame is wider than the photo", () => {
    const layout = coverLayout({ frameW: 390, frameH: 500, imgW: 900, imgH: 1600 });
    assert.equal(layout.renderW, 390);
    assert.ok(layout.renderH > 500);
    assert.equal(layout.offsetX, 0);
    assert.ok(layout.offsetY < 0);
  });
});

describe("image <-> frame mapping", () => {
  it("round-trips a pin through a tall phone crop", () => {
    const box = { frameW: 390, frameH: 720, imgW: 1200, imgH: 1600 };
    const image = { x: 48, y: 34 };
    const frame = imagePercentToFrame(image.x, image.y, box);
    const back = framePercentToImage(frame.x, frame.y, box);
    assert.ok(Math.abs(back.x - image.x) < 0.05);
    assert.ok(Math.abs(back.y - image.y) < 0.05);
  });

  it("keeps a centre pin on the garment when the frame is short", () => {
    const tall = { frameW: 390, frameH: 720, imgW: 900, imgH: 1200 };
    const short = { frameW: 358, frameH: 320, imgW: 900, imgH: 1200 };
    const image = { x: 50, y: 40 };
    const onTall = imagePercentToFrame(image.x, image.y, tall);
    const onShort = imagePercentToFrame(image.x, image.y, short);
    assert.notEqual(Math.round(onTall.y), Math.round(onShort.y));
    const backShort = framePercentToImage(onShort.x, onShort.y, short);
    assert.ok(Math.abs(backShort.y - image.y) < 0.05);
  });

  it("clamps pins to the photo", () => {
    assert.equal(clampPin(-4), 1);
    assert.equal(clampPin(140), 99);
    assert.equal(clampPin(42.36), 42.4);
  });

  it("treats off-crop pins as out of frame", () => {
    assert.equal(inFrame({ x: 50, y: 50 }), true);
    assert.equal(inFrame({ x: 50, y: -40 }), false);
  });
});

describe("focusPosY", () => {
  const frame = 695 / 644; // desktop look card
  const img = 3 / 4;

  it("keeps every pin inside the cover window when their span fits", () => {
    const tags = [{ y: 28 }, { y: 40 }, { y: 72 }, { y: 90 }];
    const posY = focusPosY(tags, frame, img);
    for (const t of tags) {
      const box = { frameW: 695, frameH: 644, imgW: 900, imgH: 1200, posY };
      assert.equal(inFrame(imagePercentToFrame(50, t.y, box), 0), true, `pin at ${t.y}%`);
    }
  });

  it("falls back to the shared default when the frame shows the whole photo height", () => {
    assert.equal(focusPosY([{ y: 10 }], 0.5, 0.75), COVER_POS_Y);
    assert.equal(focusPosY([], frame, img), COVER_POS_Y);
  });

  it("stays within 0..1 for pins hugging an edge", () => {
    const top = focusPosY([{ y: 2 }, { y: 8 }], frame, img);
    const bottom = focusPosY([{ y: 92 }, { y: 98 }], frame, img);
    assert.ok(top >= 0 && top <= 1 && bottom >= 0 && bottom <= 1);
    assert.equal(top, 0);
    assert.equal(bottom, 1);
  });
});

describe("pinInCrop", () => {
  const crop = centeredCrop(1152, 1728);

  it("keeps a pin inside the stored 3:4 window", () => {
    const blouse = pinInCrop({ x: 52, y: 27 }, crop);
    assert.equal(blouse.inside, true);
    assert.ok(blouse.y > 0 && blouse.y < 100);
  });

  it("marks the Sun-Bleached sandals pin as outside that window", () => {
    const sandals = pinInCrop({ x: 41, y: 95 }, crop);
    assert.equal(sandals.inside, false);
    assert.ok(sandals.y > 100);
  });

  it("maps a pin near the crop edge and keeps it within the 3:4 image", () => {
    const edge = pinInCrop({ x: 99.5, y: 94 }, crop);
    assert.equal(edge.inside, true);
    assert.ok(edge.x <= 100 && edge.y <= 100);
    assert.ok(Math.abs((edge.x / 100) * 390 - 388.05) < 2);
    assert.ok(Math.abs((edge.y / 100) * 520 - 518.7) < 2);
  });

  it("treats a missing crop as the full photo", () => {
    assert.equal(pinInCrop({ x: 10, y: 10 }, null).inside, true);
    assert.equal(pinInCrop({ x: -2, y: 10 }, null).inside, false);
  });
});

describe("nudgePinInside", () => {
  it("leaves a centred pin alone", () => {
    assert.deepEqual(nudgePinInside(50, 40, 400, 600), { dx: 0, dy: 0, leader: false });
  });

  it("pulls an edge pin inside and asks for a leader", () => {
    const nudge = nudgePinInside(1, 98, 200, 400, 16);
    assert.ok(nudge.dx > 0);
    assert.ok(nudge.dy < 0);
    assert.equal(nudge.leader, true);
    assert.ok(Math.abs((1 / 100) * 200 + nudge.dx - 16) < 0.01);
  });

  it("does nothing without a frame", () => {
    assert.deepEqual(nudgePinInside(0, 0, 0, 0), { dx: 0, dy: 0, leader: false });
  });
});

describe("phone crop pin mapping", () => {
  const crop = { x: 0.2, y: 0.25, w: 0.5, h: 0.5 };

  it("maps a Gemini pin on the cropped photo back onto the full image", () => {
    const mapped = mapCropPercentToImage({ x: 50, y: 20 }, crop);
    assert.equal(mapped.x, 45);
    assert.equal(mapped.y, 35);
    const frame = pinInCrop(mapped, crop);
    assert.equal(frame.inside, true);
    assert.ok(Math.abs(frame.x - 50) < 0.2);
    assert.ok(Math.abs(frame.y - 20) < 0.2);
  });

  it("keeps a full-image pin inside the active crop when the cropped upload fails", () => {
    const kept = keepPinInsideCrop({ x: 4, y: 90 }, { x: 0.1, y: 0.2, w: 0.6, h: 0.5 });
    const frame = pinInCrop(kept, { x: 0.1, y: 0.2, w: 0.6, h: 0.5 });
    assert.equal(frame.inside, true);
    assert.ok(kept.x > 10 && kept.x < 70);
    assert.ok(kept.y > 20 && kept.y < 70);
  });

  it("leaves a full-frame crop as an identity map", () => {
    const mapped = mapCropPercentToImage({ x: 48, y: 36 }, { x: 0, y: 0, w: 1, h: 1 });
    assert.equal(mapped.x, 48);
    assert.equal(mapped.y, 36);
  });
});

describe("visibleCropCentre", () => {
  it("returns V's centre in 0–1 coordinates", () => {
    const visible = { x: 0.1, y: 0.2, w: 0.6, h: 0.5 };
    assert.deepEqual(visibleCropCentre(visible), { x: 0.4, y: 0.45 });
  });

  it("centres a 3:4 crop that fills a matching plate", () => {
    const stored = centeredCrop(900, 1200);
    const visible = visibleCrop(stored, 900, 1200, 390, 520);
    const centre = visibleCropCentre(visible);
    assert.ok(Math.abs(centre.x - 0.5) < 1e-10);
    assert.ok(Math.abs(centre.y - 0.5) < 1e-10);
    assert.deepEqual(pinAtVisibleCentre(visible), { x: 50, y: 50 });
  });

  it("follows an off-centre visible window rather than the stored crop", () => {
    const stored = { x: 0.2, y: 0.3, w: 0.4, h: 0.4 };
    const visible = visibleCrop(stored, 1000, 1000, 500, 400);
    const centre = visibleCropCentre(visible);
    assert.ok(Math.abs(centre.x - 0.4) < 1e-10);
    assert.ok(Math.abs(centre.y - 0.5) < 1e-10);
    const pin = pinAtVisibleCentre(visible);
    assert.ok(Math.abs(pin.x - 40) < 0.05);
    assert.ok(Math.abs(pin.y - 50) < 0.05);
  });

  it("falls back to the photo centre when the window is empty", () => {
    assert.deepEqual(visibleCropCentre({ x: 0, y: 0, w: 0, h: 0 }), { x: 0.5, y: 0.5 });
  });
});
