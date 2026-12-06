import type { ProductTag } from "@looktag/shared";
import { pieceDisplay } from "./piece-display";

function tag(overrides: Partial<ProductTag> = {}): ProductTag {
  return {
    id: "pin-1",
    x: 40,
    y: 30,
    name: "Sunday Coat",
    brand: "Atelier",
    price: "120",
    currency: "EUR",
    url: "https://www.zalando.de/sunday-coat-abc12-cde.html",
    retailerId: "zalando",
    offers: [
      {
        id: "worn-offer",
        url: "https://www.zalando.de/sunday-coat-abc12-cde.html",
        price: "120",
        currency: "EUR",
        retailerId: "zalando",
      },
      {
        id: "cheaper",
        url: "https://www.aboutyou.de/p/sunday-coat",
        price: "90",
        currency: "EUR",
        retailerId: "aboutyou",
      },
    ],
    ...overrides,
  };
}

describe("piece display", () => {
  it("shops the worn page and labels it with that retailer", () => {
    const row = pieceDisplay(
      tag({
        wornUrl: "https://www.zalando.de/sunday-coat-abc12-cde.html",
        wornRetailerId: "zalando",
      }),
    );
    expect(row.url).toBe("https://www.zalando.de/sunday-coat-abc12-cde.html");
    expect(row.shopLabel).toBe("Shop Zalando");
    expect(row.retailer).toBe("Zalando");
    expect(row.priceLabel).toMatch(/120/);
    expect(row.priceLabel).toMatch(/€/);
  });

  it("uses the first live offer when nothing was worn", () => {
    const row = pieceDisplay(tag());
    expect(row.shopLabel).toBe("Shop Zalando");
    expect(row.url).toContain("zalando.de");
    expect(row.priceLabel).toContain("120");
  });

  it("hides the shop link when there is no page", () => {
    const row = pieceDisplay(tag({ url: "", offers: [], wornUrl: "" }));
    expect(row.url).toBeNull();
    expect(row.shopLabel).toBeNull();
    expect(row.name).toBe("Sunday Coat");
  });
});
