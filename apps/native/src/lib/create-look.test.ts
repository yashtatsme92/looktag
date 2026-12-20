import { validateCreateLook, imageDataUrl, newPin, pinPoint, MAX_LOOK_PHOTO_CHARS } from "./create-look";

const jpeg = imageDataUrl("image/jpeg", "abcd");

function draft(overrides: Partial<Parameters<typeof validateCreateLook>[0]> = {}) {
  return {
    title: "Sunday Coat",
    caption: "",
    imageSrc: jpeg,
    pins: [] as ReturnType<typeof newPin>[],
    ...overrides,
  };
}

describe("create look form", () => {
  it("maps a tap to a point on the photo", () => {
    expect(pinPoint(50, 25, 100, 200)).toEqual({ x: 50, y: 12.5 });
    expect(pinPoint(-10, 500, 100, 100)).toEqual({ x: 0, y: 100 });
    expect(pinPoint(1, 1, 0, 100)).toBeNull();
  });

  it("requires a name and a photo, and keeps the caption optional", () => {
    expect(validateCreateLook(draft({ title: "  " }))).toEqual({ ok: false, error: "Give the look a name." });
    expect(validateCreateLook(draft({ imageSrc: "" }))).toEqual({
      ok: false,
      error: "Add a photo before publishing.",
    });
    const created = validateCreateLook(draft({ caption: "  Wool  " }));
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.title).toBe("Sunday Coat");
    expect(created.value.caption).toBe("Wool");
    expect(created.value.tags).toEqual([]);
  });

  it("omits an empty caption and rejects a photo that is not a data URL", () => {
    const created = validateCreateLook(draft());
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.caption).toBeUndefined();
    expect(validateCreateLook(draft({ imageSrc: "https://example.com/coat.jpg" })).ok).toBe(false);
    expect(validateCreateLook(draft({ imageSrc: "data:image/gif;base64,abcd" })).ok).toBe(false);
  });

  it("rejects a photo over the server size bound", () => {
    const huge = `${jpeg}${"a".repeat(MAX_LOOK_PHOTO_CHARS)}`;
    expect(validateCreateLook(draft({ imageSrc: huge }))).toEqual({
      ok: false,
      error: "That photo is too large. Compress it and try again.",
    });
  });

  it("builds a pin from name, retailer, and shop URL and never a price", () => {
    const created = validateCreateLook(
      draft({
        pins: [
          {
            ...newPin("pin-coat", 40, 30),
            name: " Column dress ",
            retailer: "COS",
            shopUrl: "https://www.cos.com/en/product/column-dress",
          },
        ],
      }),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const tag = created.value.tags?.[0];
    expect(tag).toMatchObject({
      id: "pin-coat",
      x: 40,
      y: 30,
      name: "Column dress",
      brand: "COS",
      price: "",
      currency: "",
      url: "https://www.cos.com/en/product/column-dress",
      retailerId: "cos",
      wornUrl: "https://www.cos.com/en/product/column-dress",
      wornRetailerId: "cos",
      offers: [],
    });
    expect(JSON.stringify(created.value)).not.toMatch(/cheapest|[$€£]/i);
    expect(tag && "priceLabel" in tag).toBe(false);
  });

  it("requires a piece name and a web shop link", () => {
    expect(validateCreateLook(draft({ pins: [newPin("pin-1", 10, 10)] }))).toEqual({
      ok: false,
      error: "Name each piece.",
    });
    expect(
      validateCreateLook(
        draft({
          pins: [{ ...newPin("pin-1", 10, 10), name: "Tote", shopUrl: "javascript:alert(1)" }],
        }),
      ),
    ).toEqual({ ok: false, error: "Shop link must start with http:// or https://." });
    expect(
      validateCreateLook(
        draft({
          pins: [{ ...newPin("pin-1", 120, 10), name: "Tote" }],
        }),
      ),
    ).toEqual({ ok: false, error: "Place each piece on the photo." });
  });
});
