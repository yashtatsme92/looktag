import type { ProductTag } from "@looktag/shared";
import { absoluteMediaUrl, detailImageUrl } from "./media";
import { pieceDisplay } from "./piece-display";

/** Title ink. Slightly warmer than the UI black so look names stay editorial. */
export const TITLE_INK = "#1C1B1A";
export const HAIRLINE = "#E5E5E5";
export const PAGE = "#F4F4F4";
export const SURFACE = "#FFFFFF";
export const INK = "#111111";
export const META = "#666666";
export const CONTROL_RADIUS = 12;
export const TOUCH = 44;
/** Pin pulse and piece highlight. Same duration so they stay in sync. */
export const PIN_PULSE_MS = 180;

export const DETAIL_SECTIONS = ["hero", "title", "actions", "pieces"] as const;

type SlideImage = NonNullable<Parameters<typeof detailImageUrl>[1]["images"]>;

export type LookSlide = { id: string; uri: string; showPins: boolean };

export function lookSlides(
  baseUrl: string,
  look: {
    imageSrc: string;
    images?: SlideImage;
    gallery?: { id: string; imageSrc: string; images?: SlideImage }[];
  },
): LookSlide[] {
  const cover: LookSlide = { id: "cover", uri: detailImageUrl(baseUrl, look), showPins: true };
  const extras = (look.gallery ?? []).map((slide) => ({
    id: slide.id,
    uri: slide.images
      ? detailImageUrl(baseUrl, { imageSrc: slide.imageSrc, images: slide.images })
      : absoluteMediaUrl(baseUrl, slide.imageSrc),
    showPins: false,
  }));
  return [cover, ...extras];
}

export function slideCount(look: { gallery?: readonly unknown[] }): number {
  return 1 + (look.gallery?.length ?? 0);
}

/** Quiet "1/N" badge. Hidden when the look is a single photo. */
export function slideBadge(count: number): string | null {
  if (count <= 1) return null;
  return `1/${count}`;
}

export function atHandle(value: string | null | undefined): string {
  const raw = (value ?? "").trim().replace(/^@+/, "");
  return raw ? `@${raw}` : "";
}

export function lookHandle(look: { creator?: string | null; creatorHandle?: string | null }): string {
  return atHandle(look.creatorHandle || look.creator);
}

export function pieceCountLabel(count: number): string {
  return count === 1 ? "1 piece" : `${count} pieces`;
}

export type DetailPiece = {
  id: string;
  pinNumber: number;
  name: string;
  retailer: string;
  /** Visible button. Always "Shop ↗". Never a price or "cheapest". */
  shopText: "Shop ↗";
  shopA11y: string;
  url: string | null;
  thumbnail: string | null;
};

export function detailPieces(tags: ProductTag[]): DetailPiece[] {
  return tags.map((tag, index) => {
    const row = pieceDisplay(tag);
    const thumbnail = tag.offers?.find((offer) => offer.imageUrl)?.imageUrl ?? null;
    return {
      id: row.id,
      pinNumber: index + 1,
      name: row.name,
      retailer: row.retailer,
      shopText: "Shop ↗",
      shopA11y: row.url ? `Shop ${row.retailer}` : "Shop unavailable",
      url: row.url,
      thumbnail,
    };
  });
}

/**
 * Fallback piece thumbnail when no offer image exists: the look's own 3:4 photo,
 * zoomed and centred on the pin, clamped so the crop never shows empty edges.
 */
export function pinThumbFrame(xPercent: number, yPercent: number, size = TOUCH, zoom = 3) {
  const width = size * zoom;
  const height = (width * 4) / 3;
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  const left = clamp(size / 2 - (xPercent / 100) * width, size - width, 0);
  const top = clamp(size / 2 - (yPercent / 100) * height, size - height, 0);
  return { width, height, left, top };
}

export type PieceFocus = {
  selectedId: string;
  /** Pin taps scroll the matching row. Row taps do not move the page. */
  scrollToId: string | null;
  /** Row taps pulse the pin. Pin taps do not. */
  pulseId: string | null;
};

export function focusFromPin(id: string): PieceFocus {
  return { selectedId: id, scrollToId: id, pulseId: null };
}

export function focusFromRow(id: string): PieceFocus {
  return { selectedId: id, scrollToId: null, pulseId: id };
}

/**
 * Border width stays 1.5 in both states so highlighting a row
 * does not change its height (zero vertical jump).
 */
export function pieceChrome(selected: boolean) {
  return {
    borderWidth: 1.5,
    borderRadius: CONTROL_RADIUS,
    borderColor: selected ? INK : HAIRLINE,
    backgroundColor: selected ? PAGE : SURFACE,
    minHeight: TOUCH,
    shadowOpacity: 0,
    elevation: 0,
  };
}

/** Title/action band under the look photo: #1C1B1A surface with light type, as on thelooktag.com. */
export const BAND = {
  surface: TITLE_INK,
  title: SURFACE,
  meta: "rgba(255,255,255,0.64)",
  caption: "rgba(255,255,255,0.84)",
  control: "rgba(255,255,255,0.08)",
  controlBorder: "rgba(255,255,255,0.22)",
} as const;

/**
 * One filled primary CTA per view: only the selected piece's Shop is ink-filled,
 * the rest are outlined ghosts. Border width is 1 in both states (zero jump).
 */
export function shopButtonChrome(selected: boolean) {
  return {
    button: {
      backgroundColor: selected ? INK : SURFACE,
      borderColor: selected ? INK : "#E0E0E0",
      borderWidth: 1,
      borderRadius: CONTROL_RADIUS,
      height: TOUCH,
    },
    text: { color: selected ? SURFACE : INK },
  };
}

/** Houses card: one muted line, e.g. "Berlin · Scouted", so every card keeps the same height. */
export function houseMeta(house: { city?: string | null; scouted?: boolean }): string {
  return [house.city?.trim() ?? "", house.scouted ? "Scouted" : ""].filter(Boolean).join(" · ");
}

/** Bottom tab bar: 8px breathing room above and below the 44px Create square, plus the home indicator inset. */
export const TAB_BAR_PAD = 8;
export function tabBarMetrics(bottomInset: number) {
  const content = 48;
  return {
    height: content + TAB_BAR_PAD * 2 + bottomInset,
    paddingTop: TAB_BAR_PAD,
    paddingBottom: TAB_BAR_PAD + bottomInset,
  };
}

export function feedMetrics(width: number) {
  const padding = 16;
  const columnGap = 12;
  const rowGap = 24;
  const tile = (width - padding * 2 - columnGap) / 2;
  return {
    padding,
    columnGap,
    rowGap,
    tile,
    photoHeight: (tile * 4) / 3,
    photoRadius: CONTROL_RADIUS,
  };
}

export const TAB_ITEMS = [
  { name: "index", title: "Home" },
  { name: "houses", title: "Houses" },
  { name: "create", title: "Create" },
  { name: "you", title: "You" },
] as const;

export function createTabButtonStyle() {
  return {
    width: TOUCH,
    height: TOUCH,
    borderRadius: CONTROL_RADIUS,
    backgroundColor: INK,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  };
}

export function shareMessage(origin: string, look: { id: string; title: string }): string {
  const root = origin.replace(/\/$/, "");
  return `${look.title}\n${root}/looks/${look.id}`;
}
