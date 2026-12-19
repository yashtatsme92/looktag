import {
  createLookRequestSchema,
  detectRetailer,
  isHttpUrl,
  type ProductTag,
} from "@looktag/shared";
import type { z } from "zod";

/** Same bound the server uses before it will store a look photo. */
export const MAX_LOOK_PHOTO_CHARS = Math.floor(3.5 * 1024 * 1024);

const PHOTO_RE = /^data:image\/(jpeg|jpg|png|webp)(;charset=[-\w.]+)?(;base64)?,/i;

export type LookPinDraft = {
  id: string;
  x: number;
  y: number;
  name: string;
  retailer: string;
  shopUrl: string;
};

export type CreateLookDraft = {
  title: string;
  caption: string;
  imageSrc: string;
  pins: LookPinDraft[];
};

export type CreateLookRequest = z.infer<typeof createLookRequestSchema>;

export type CreateLookResult = { ok: true; value: CreateLookRequest } | { ok: false; error: string };

/** Press point on the photo, as 0-100 percentages. Null when the frame has no size. */
export function pinPoint(
  locationX: number,
  locationY: number,
  width: number,
  height: number,
): { x: number; y: number } | null {
  if (!(width > 0) || !(height > 0)) return null;
  if (!Number.isFinite(locationX) || !Number.isFinite(locationY)) return null;
  const x = Math.min(100, Math.max(0, (locationX / width) * 100));
  const y = Math.min(100, Math.max(0, (locationY / height) * 100));
  return { x: roundTenth(x), y: roundTenth(y) };
}

export function newPin(id: string, x: number, y: number): LookPinDraft {
  return { id, x, y, name: "", retailer: "", shopUrl: "" };
}

/** JPEG, PNG, or WebP data URL. The caller has already compressed the photo. */
export function imageDataUrl(mimeType: string, base64: string): string {
  const mime = mimeType.toLowerCase();
  const kind = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpeg";
  return `data:image/${kind};base64,${base64.replace(/\s/g, "")}`;
}

/**
 * Turn the form into the POST /api/v1/looks body.
 * Piece name, retailer, and shop URL only. Price is never collected.
 */
export function validateCreateLook(draft: CreateLookDraft): CreateLookResult {
  const title = draft.title.trim();
  if (!title) return { ok: false, error: "Give the look a name." };
  if (title.length > 160) return { ok: false, error: "That name is too long." };

  const caption = draft.caption.trim();
  if (caption.length > 4000) return { ok: false, error: "That caption is too long." };

  const imageSrc = draft.imageSrc.trim();
  if (!imageSrc) return { ok: false, error: "Add a photo before publishing." };
  if (!PHOTO_RE.test(imageSrc)) return { ok: false, error: "Use a JPEG, PNG, or WebP photo." };
  if (imageSrc.length > MAX_LOOK_PHOTO_CHARS) {
    return { ok: false, error: "That photo is too large. Compress it and try again." };
  }

  if (draft.pins.length > 24) return { ok: false, error: "You can place up to 24 pieces." };

  const tags: ProductTag[] = [];
  for (const pin of draft.pins) {
    const built = pinToTag(pin);
    if (!built.ok) return built;
    tags.push(built.tag);
  }

  const value = {
    title,
    ...(caption ? { caption } : {}),
    imageSrc,
    tags,
  };
  const parsed = createLookRequestSchema.safeParse(value);
  if (!parsed.success) return { ok: false, error: "Check the look and try again." };
  return { ok: true, value: parsed.data };
}

function pinToTag(pin: LookPinDraft): { ok: true; tag: ProductTag } | { ok: false; error: string } {
  const name = pin.name.trim();
  if (!name) return { ok: false, error: "Name each piece." };
  if (name.length > 160) return { ok: false, error: "That piece name is too long." };
  const retailer = pin.retailer.trim();
  if (retailer.length > 80) return { ok: false, error: "That retailer name is too long." };
  const shopUrl = pin.shopUrl.trim();
  if (shopUrl && !isHttpUrl(shopUrl)) {
    return { ok: false, error: "Shop link must start with http:// or https://." };
  }
  if (shopUrl.length > 2048) return { ok: false, error: "That shop link is too long." };
  if (!Number.isFinite(pin.x) || !Number.isFinite(pin.y) || pin.x < 0 || pin.x > 100 || pin.y < 0 || pin.y > 100) {
    return { ok: false, error: "Place each piece on the photo." };
  }

  const detected = shopUrl ? detectRetailer(shopUrl) : undefined;
  const retailerId = detected?.id ?? "";
  return {
    ok: true,
    tag: {
      id: pin.id,
      x: pin.x,
      y: pin.y,
      name,
      brand: retailer,
      price: "",
      currency: "",
      url: shopUrl,
      retailerId,
      offers: [],
      wornUrl: shopUrl,
      wornRetailerId: retailerId,
    },
  };
}

function roundTenth(value: number): number {
  return Math.round(value * 10) / 10;
}
