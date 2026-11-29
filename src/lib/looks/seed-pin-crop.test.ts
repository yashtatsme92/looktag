import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SEED_LABEL_LOOKS } from "../labels/seed.ts";
import { centeredCrop } from "./crop.ts";
import { pinInCrop } from "./pin-map.ts";
import { SEED_LOOKS } from "./seed.ts";

/** Seed look photos are 1152×1728 (2:3). `centeredCrop` is the default 3:4 window. */
const SEED_IMAGE = { w: 1152, h: 1728 };

/**
 * Crop-space margin so a pin marker is not clipped at the frame edge.
 * Matches LookCanvas `PIN_DOT_RADIUS_PX` (14) on a ~467px-tall 3:4 frame
 * (slightly stricter than a 390×520 phone frame at ~2.7%).
 */
const CROP_MARGIN_PCT = 3;

const NEW_SEED_LOOK_IDS = new Set([
  "seed-elena-carbon-suit",
  "seed-jonas-grey-briefing",
  "seed-elena-kreuzberg-saturday",
  "seed-elena-tiergarten-coat",
  "seed-elena-late-reservation",
]);

const NEW_HOUSE_LOOK_IDS = new Set([
  "house-stein-binder-desk",
  "house-allee-saturday",
  "house-casa-late-light",
]);

function assertPinInVisibleCrop(
  lookId: string,
  tag: { id: string; x: number; y: number },
  crop: ReturnType<typeof centeredCrop>,
) {
  const mapped = pinInCrop({ x: tag.x, y: tag.y }, crop);
  const label = `${lookId} ${tag.id} (${tag.x}, ${tag.y}) → crop y=${mapped.y.toFixed(2)}`;
  assert.equal(mapped.inside, true, `${label} falls outside the centered 3:4 crop`);
  assert.ok(
    mapped.y >= CROP_MARGIN_PCT && mapped.y <= 100 - CROP_MARGIN_PCT,
    `${label} sits too close to the crop edge (need ${CROP_MARGIN_PCT}–${100 - CROP_MARGIN_PCT}% in crop space so the marker is not clipped)`,
  );
}

describe("seeded pin crop visibility", () => {
  const crop = centeredCrop(SEED_IMAGE.w, SEED_IMAGE.h);

  it("uses the app centered 3:4 crop of a 2:3 photo", () => {
    assert.equal(crop.x, 0);
    assert.equal(crop.w, 1);
    assert.ok(Math.abs(crop.h - 8 / 9) < 1e-12);
    assert.ok(Math.abs(crop.y - 1 / 18) < 1e-12);
  });

  it("keeps every pin on the new EU-retailer looks inside the visible crop with marker margin", () => {
    const looks = SEED_LOOKS.filter((look) => NEW_SEED_LOOK_IDS.has(look.id));
    assert.equal(looks.length, NEW_SEED_LOOK_IDS.size);
    for (const look of looks) {
      assert.ok(look.tags.length > 0, look.id);
      for (const tag of look.tags) {
        assertPinInVisibleCrop(look.id, tag, crop);
      }
    }
  });

  it("keeps every pin on the new house looks inside the visible crop with marker margin", () => {
    const looks = SEED_LABEL_LOOKS.filter((look) => NEW_HOUSE_LOOK_IDS.has(look.id));
    assert.equal(looks.length, NEW_HOUSE_LOOK_IDS.size);
    for (const look of looks) {
      assert.ok(look.tags.length > 0, look.id);
      for (const tag of look.tags) {
        assertPinInVisibleCrop(look.id, tag, crop);
      }
    }
  });
});
