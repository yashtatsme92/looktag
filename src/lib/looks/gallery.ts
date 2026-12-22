import { PublicError } from "../errors/public-error.ts";
import type { CropRect } from "./crop.ts";
import { parseStoredLookImages, toPublicImages, type LookImages, type StoredLookImages } from "./image-variants.ts";

/** Slides 2–6. Slide 1 is the cover stored on the look row itself. */
export const MAX_GALLERY_SLIDES = 5;
export const MAX_LOOK_PHOTOS = 6;

const SLIDE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;

export type StoredGallerySlide = {
  id: string;
  imageSrc: string;
  variants: StoredLookImages | null;
  crop?: CropRect;
};

export type LookGallerySlide = {
  id: string;
  imageSrc: string;
  images?: LookImages;
  crop?: CropRect;
};

export type GalleryHero = {
  imageSrc: string;
  variants: StoredLookImages | null;
  crop?: CropRect;
};

function readCrop(value: unknown): CropRect | undefined {
  if (!value || typeof value !== "object") return undefined;
  const crop = value as Partial<CropRect>;
  if (
    Number.isFinite(crop.x) &&
    Number.isFinite(crop.y) &&
    Number.isFinite(crop.w) &&
    Number.isFinite(crop.h) &&
    crop.x! >= 0 &&
    crop.y! >= 0 &&
    crop.w! > 0 &&
    crop.h! > 0 &&
    crop.x! + crop.w! <= 1 &&
    crop.y! + crop.h! <= 1
  ) {
    return { x: crop.x!, y: crop.y!, w: crop.w!, h: crop.h! };
  }
  return undefined;
}

/** Drop malformed rows and cap at 5. Empty input is an empty gallery. */
export function parseGalleryJson(raw: string | null | undefined): StoredGallerySlide[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const slides: StoredGallerySlide[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const row = item as { id?: unknown; imageSrc?: unknown; variants?: unknown; crop?: unknown };
      const id = typeof row.id === "string" ? row.id : "";
      const imageSrc = typeof row.imageSrc === "string" ? row.imageSrc : "";
      if (!SLIDE_ID.test(id) || !imageSrc || imageSrc.length > 2_000_000) continue;
      let variants: StoredLookImages | null = null;
      if (row.variants != null) {
        variants = parseStoredLookImages(JSON.stringify(row.variants));
        if (!variants) continue;
      }
      slides.push({ id, imageSrc, variants, crop: readCrop(row.crop) });
      if (slides.length === MAX_GALLERY_SLIDES) break;
    }
    return slides;
  } catch {
    return [];
  }
}

export function toPublicGallery(slides: StoredGallerySlide[]): LookGallerySlide[] {
  return slides.map((slide) => ({
    id: slide.id,
    imageSrc: slide.imageSrc,
    images: slide.variants ? toPublicImages(slide.variants) : undefined,
    crop: slide.crop,
  }));
}

export function serializeGallery(slides: StoredGallerySlide[]): string | null {
  if (!slides.length) return null;
  return JSON.stringify(slides);
}

export function isSlideId(id: string): boolean {
  return SLIDE_ID.test(id);
}

/**
 * Build the next gallery from the requested order. Promoting `heroSlideId`
 * exchanges that slot's photo with the cover and keeps the slot id, so R2
 * keys stay put. Pins on the cover must be explicitly moved or cleared.
 */
export function assembleGallery(input: {
  current: StoredGallerySlide[];
  requested: Array<{ id?: string; stored?: StoredGallerySlide }>;
  hero: GalleryHero;
  heroSlideId?: string;
  pins?: "move" | "clear";
  pinCount: number;
}): { hero: GalleryHero; slides: StoredGallerySlide[]; removed: StoredGallerySlide[]; clearPins: boolean } {
  if (input.requested.length > MAX_GALLERY_SLIDES) {
    throw new PublicError("A look can have 6 photos.");
  }
  const byId = new Map(input.current.map((slide) => [slide.id, slide]));
  const seen = new Set<string>();
  const slides: StoredGallerySlide[] = [];
  for (const req of input.requested) {
    if (req.stored) {
      if (!isSlideId(req.stored.id)) throw new PublicError("Invalid photo.");
      if (seen.has(req.stored.id)) throw new PublicError("Each photo can only appear once.");
      seen.add(req.stored.id);
      slides.push(req.stored);
      continue;
    }
    if (!req.id || !byId.has(req.id)) throw new PublicError("That photo is not on this look.");
    if (seen.has(req.id)) throw new PublicError("Each photo can only appear once.");
    seen.add(req.id);
    slides.push(byId.get(req.id)!);
  }
  let hero = input.hero;
  let clearPins = false;
  if (input.heroSlideId) {
    const index = slides.findIndex((slide) => slide.id === input.heroSlideId);
    if (index < 0) throw new PublicError("Choose a photo on this look to set as cover.");
    if (input.pinCount > 0 && input.pins !== "move" && input.pins !== "clear") {
      throw new PublicError("Pins are placed on your current cover.");
    }
    const promoted = slides[index]!;
    slides[index] = {
      id: promoted.id,
      imageSrc: hero.imageSrc,
      variants: hero.variants,
      crop: hero.crop,
    };
    hero = { imageSrc: promoted.imageSrc, variants: promoted.variants, crop: promoted.crop };
    clearPins = input.pins === "clear";
  }
  const removed = input.current.filter((slide) => !seen.has(slide.id));
  return { hero, slides, removed, clearPins };
}

export type GalleryGestureInput = {
  spotlight: boolean;
  key?: "ArrowLeft" | "ArrowRight";
  /** Photo swipes never step pins. Piece-card swipes step pins only while a pin is open. */
  pointer?: "photo" | "piece";
  dx?: number;
  slide: number;
  slideCount: number;
};

export type GalleryGesture = {
  action: "step-pin" | "change-slide" | "none";
  direction: 1 | -1 | 0;
  slide: number;
  clearSpotlight: boolean;
};

function directionOf(input: GalleryGestureInput): 1 | -1 | 0 {
  if (input.key === "ArrowRight") return 1;
  if (input.key === "ArrowLeft") return -1;
  if (input.pointer && input.dx !== undefined && Math.abs(input.dx) > 48) {
    return input.dx < 0 ? 1 : -1;
  }
  return 0;
}

/** Clamped slide changes, no wrap. Photo swipes never move pins. */
export function galleryGesture(input: GalleryGestureInput): GalleryGesture {
  const direction = directionOf(input);
  const stay: GalleryGesture = { action: "none", direction: 0, slide: input.slide, clearSpotlight: false };
  if (!direction) return stay;
  if (input.pointer === "photo") {
    const next = Math.max(0, Math.min(input.slideCount - 1, input.slide + direction));
    if (next === input.slide) return stay;
    return { action: "change-slide", direction, slide: next, clearSpotlight: input.slide === 0 };
  }
  if (input.spotlight && (input.key || input.pointer === "piece")) {
    return { action: "step-pin", direction, slide: input.slide, clearSpotlight: false };
  }
  if (!input.spotlight && input.key) {
    const next = Math.max(0, Math.min(input.slideCount - 1, input.slide + direction));
    if (next === input.slide) return stay;
    return { action: "change-slide", direction, slide: next, clearSpotlight: input.slide === 0 };
  }
  return stay;
}
