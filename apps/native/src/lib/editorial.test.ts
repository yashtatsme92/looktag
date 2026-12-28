import type { ProductTag } from "@looktag/shared";
import {
  DETAIL_SECTIONS,
  PIN_PULSE_MS,
  TAB_ITEMS,
  createTabButtonStyle,
  detailPieces,
  feedMetrics,
  focusFromPin,
  focusFromRow,
  lookHandle,
  lookSlides,
  pieceChrome,
  pieceCountLabel,
  pinThumbFrame,
  BAND,
  houseMeta,
  shopButtonChrome,
  tabBarMetrics,
  shareMessage,
  slideBadge,
  slideCount,
} from "./editorial";

function tag(id: string, name: string): ProductTag {
  return {
    id,
    x: 20,
    y: 30,
    name,
    brand: "Atelier",
    price: "€120",
    currency: "EUR",
    url: "https://www.zalando.de/coat",
    retailerId: "zalando",
    offers: [
      {
        id: "offer",
        url: "https://www.zalando.de/coat",
        price: "€120",
        currency: "EUR",
        retailerId: "zalando",
        imageUrl: "https://cdn.example/coat.jpg",
      },
    ],
  };
}

describe("look detail model", () => {
  const look = {
    imageSrc: "/looks/coat.webp",
    images: {
      thumb: "/t.webp",
      feed: "/f.webp",
      card: "/c.webp",
      detail: "/d.webp",
      jpeg: { thumb: "/t.jpg", feed: "/f.jpg", card: "/c.jpg", detail: "/d.jpg" },
      width: 900,
      height: 1200,
      srcWidth: { thumb: 1, feed: 1, card: 1, detail: 1 },
    },
    gallery: [
      { id: "slide-2", imageSrc: "/looks/back.webp" },
      { id: "slide-3", imageSrc: "/looks/detail.webp" },
    ],
  };

  it("puts pins on the cover only and keeps later slides pin-free", () => {
    const slides = lookSlides("https://thelooktag.com", look);
    expect(slides.map((slide) => slide.showPins)).toEqual([true, false, false]);
    expect(slides[0]?.uri).toBe("https://thelooktag.com/d.webp");
    expect(slides[1]?.uri).toBe("https://thelooktag.com/looks/back.webp");
    expect(slideCount(look)).toBe(3);
    expect(slideBadge(1)).toBeNull();
    expect(slideBadge(3)).toBe("1/3");
  });

  it("orders the screen so the shop link cannot sit between the photo and the title", () => {
    expect(DETAIL_SECTIONS).toEqual(["hero", "title", "actions", "pieces"]);
    expect(DETAIL_SECTIONS.indexOf("hero")).toBeLessThan(DETAIL_SECTIONS.indexOf("title"));
    expect(DETAIL_SECTIONS.indexOf("title")).toBeLessThan(DETAIL_SECTIONS.indexOf("pieces"));
  });

  it("keeps every piece row the same shape and never shows a price", () => {
    const rows = detailPieces([tag("a", "Sunday Coat"), tag("b", "Trouser")]);
    expect(rows.map((row) => row.pinNumber)).toEqual([1, 2]);
    expect(rows.every((row) => row.shopText === "Shop ↗")).toBe(true);
    expect(rows[0]?.thumbnail).toBe("https://cdn.example/coat.jpg");
    const visible = rows.map((row) => [row.name, row.retailer, row.shopText].join(" ")).join(" ");
    expect(visible).not.toMatch(/cheapest|[$€£¥]/i);
    expect(visible).not.toMatch(/\d/);
  });

  it("highlights a pin's row without changing the row's box", () => {
    const pin = focusFromPin("a");
    const row = focusFromRow("b");
    expect(pin).toEqual({ selectedId: "a", scrollToId: "a", pulseId: null });
    expect(row).toEqual({ selectedId: "b", scrollToId: null, pulseId: "b" });
    expect(pieceChrome(false).borderWidth).toBe(pieceChrome(true).borderWidth);
    expect(pieceChrome(true)).toMatchObject({ borderColor: "#111111", backgroundColor: "#F4F4F4" });
    expect(pieceChrome(false).shadowOpacity).toBe(0);
    expect(PIN_PULSE_MS).toBe(180);
  });

  it("formats the handle, piece count, and share text", () => {
    expect(lookHandle({ creatorHandle: "amara", creator: "Amara Cole" })).toBe("@amara");
    expect(lookHandle({ creator: "@studio" })).toBe("@studio");
    expect(pieceCountLabel(1)).toBe("1 piece");
    expect(pieceCountLabel(2)).toBe("2 pieces");
    expect(shareMessage("https://thelooktag.com/", { id: "look-1", title: "Sunday Coat" })).toBe(
      "Sunday Coat\nhttps://thelooktag.com/looks/look-1",
    );
  });
});

describe("feed and tabs", () => {
  it("uses a 2-column 3:4 grid with a 12px gap and 24px row spacing", () => {
    const metrics = feedMetrics(390);
    expect(metrics.padding).toBe(16);
    expect(metrics.columnGap).toBe(12);
    expect(metrics.rowGap).toBe(24);
    expect(metrics.tile).toBe((390 - 32 - 12) / 2);
    expect(metrics.photoHeight / metrics.tile).toBeCloseTo(4 / 3);
    expect(metrics.photoRadius).toBe(12);
  });

  it("orders tabs Home, Houses, Create, You and keeps Create a rounded square", () => {
    expect(TAB_ITEMS.map((item) => item.title)).toEqual(["Home", "Houses", "Create", "You"]);
    const button = createTabButtonStyle();
    expect(button.width).toBe(44);
    expect(button.height).toBe(44);
    expect(button.borderRadius).toBe(12);
    expect(button.borderRadius).not.toBe(button.width / 2);
    expect(button.backgroundColor).toBe("#111111");
  });
});

describe("pin thumbnail crop", () => {
  it("centres the pin and never shows empty edges", () => {
    const mid = pinThumbFrame(50, 50);
    expect(mid.width).toBe(132);
    expect(mid.height).toBe(176);
    expect(mid.left).toBe(22 - 66);
    expect(mid.top).toBe(22 - 88);
    const corner = pinThumbFrame(0, 100);
    expect(corner.left).toBe(0);
    expect(corner.top).toBe(44 - 176);
  });
});

describe("editorial polish", () => {
  it("has one filled primary Shop: selected is ink, the rest are ghosts, same border width", () => {
    const on = shopButtonChrome(true);
    const off = shopButtonChrome(false);
    expect(on.button).toMatchObject({ backgroundColor: "#111111", borderRadius: 12, height: 44 });
    expect(on.text.color).toBe("#FFFFFF");
    expect(off.button).toMatchObject({ backgroundColor: "#FFFFFF", borderColor: "#E0E0E0", height: 44 });
    expect(off.text.color).toBe("#111111");
    expect(on.button.borderWidth).toBe(off.button.borderWidth);
  });

  it("uses a #1C1B1A band with light type", () => {
    expect(BAND.surface).toBe("#1C1B1A");
    expect(BAND.title).toBe("#FFFFFF");
  });

  it("puts city and Scouted on one line", () => {
    expect(houseMeta({ city: "Berlin", scouted: true })).toBe("Berlin · Scouted");
    expect(houseMeta({ city: "Paris", scouted: false })).toBe("Paris");
    expect(houseMeta({ city: "", scouted: true })).toBe("Scouted");
    expect(houseMeta({ city: "" })).toBe("");
  });

  it("pads the tab bar 8px above and below plus the home indicator", () => {
    expect(tabBarMetrics(34)).toEqual({ height: 48 + 16 + 34, paddingTop: 8, paddingBottom: 42 });
    expect(tabBarMetrics(0).paddingBottom).toBe(8);
  });
});
