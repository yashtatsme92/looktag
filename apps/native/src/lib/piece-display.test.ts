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
    expect(row).not.toHaveProperty("priceLabel");
  });

  it("uses the first live offer when nothing was worn", () => {
    const row = pieceDisplay(tag());
    expect(row.shopLabel).toBe("Shop Zalando");
    expect(row.url).toContain("zalando.de");
    expect(row).not.toHaveProperty("priceLabel");
  });

  it("hides the shop link when there is no page", () => {
    const row = pieceDisplay(tag({ url: "", offers: [], wornUrl: "" }));
    expect(row.url).toBeNull();
    expect(row.shopLabel).toBeNull();
    expect(row.name).toBe("Sunday Coat");
  });

  it("shows the typed retailer when the shop is not in the catalog", () => {
    const row = pieceDisplay(
      tag({
        brand: "Atelier Noir",
        retailerId: "",
        url: "https://atelier-noir.example/coat",
        wornUrl: "https://atelier-noir.example/coat",
        wornRetailerId: "",
        offers: [],
        price: "",
        currency: "",
      }),
    );
    expect(row.retailer).toBe("Atelier Noir");
    expect(row.shopLabel).toBe("Shop Atelier Noir");
    expect(row.url).toBe("https://atelier-noir.example/coat");
    expect(JSON.stringify(row)).not.toMatch(/priceLabel|cheapest|[$€£]/);
  });

  it("never contains a currency symbol or price digits", () => {
    const row = pieceDisplay(
      tag({
        price: "€1280",
        currency: "EUR",
        offers: [
          {
            id: "worn-offer",
            url: "https://www.zalando.de/sunday-coat-abc12-cde.html",
            price: "€1,280",
            currency: "EUR",
            retailerId: "zalando",
          },
          {
            id: "cheaper",
            url: "https://www.aboutyou.de/p/sunday-coat",
            price: "£90.50",
            currency: "GBP",
            retailerId: "aboutyou",
          },
        ],
      }),
    );
    const visible = [row.name, row.retailer, row.shopLabel ?? ""].join(" ");
    expect(visible).not.toMatch(/[$€£¥₹₩]/);
    expect(visible).not.toMatch(/[0-9]/);
    expect(JSON.stringify(row)).not.toMatch(/1280|90\.50|1,280|priceLabel/);
    expect(row).not.toHaveProperty("priceLabel");
  });
});
