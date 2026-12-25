import { installBundledFonts } from "./install-fonts.ts";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { localStorage } from "../providers/storage/local.ts";
import {
  CREATOR_OG_FALLBACK_PATH,
  CREATOR_OG_HEIGHT,
  CREATOR_OG_WIDTH,
  creatorOgLayoutKind,
  creatorOgPhotoSlots,
  creatorOgSvg,
  resolveCreatorOgLayout,
  type CreatorOgCardInput,
} from "./creator-card.ts";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 4000;

installBundledFonts();

export type RenderedCreatorOg = {
  body: Buffer;
  contentType: "image/png" | "image/jpeg";
  etag: string;
  fallback: boolean;
};

function etagFor(body: Buffer): string {
  return `"${createHash("sha1").update(body).digest("hex")}"`;
}

function publicRoots(): string[] {
  const cwd = process.cwd();
  return [resolve(cwd, "public"), resolve(cwd, ".output/public")];
}

async function readPublicBytes(urlPath: string): Promise<Buffer | null> {
  if (!urlPath.startsWith("/") || urlPath.includes("..") || urlPath.includes("\\") || urlPath.includes("\0")) {
    return null;
  }
  const relativePath = urlPath.replace(/^\/+/, "");
  if (!relativePath) return null;
  for (const root of publicRoots()) {
    const full = resolve(root, relativePath);
    const rel = relative(root, full);
    if (!rel || rel.startsWith("..")) continue;
    try {
      return await readFile(full);
    } catch {
      // try the next public root
    }
  }
  return null;
}

function decodeDataUrl(src: string): Buffer | null {
  const match = /^data:image\/(?:jpeg|jpg|png|webp)(?:;charset=[-\w.]+)?;base64,([a-z0-9+/=\s]+)$/i.exec(src);
  if (!match?.[1]) return null;
  const bytes = Buffer.from(match[1].replace(/\s/g, ""), "base64");
  return bytes.length >= 16 && bytes.length <= MAX_IMAGE_BYTES ? bytes : null;
}

async function fetchRemoteBytes(url: string): Promise<Buffer | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, redirect: "follow" });
    if (!response.ok) return null;
    const type = response.headers.get("content-type") || "";
    if (type && !/^image\//i.test(type) && !/octet-stream/i.test(type)) return null;
    const buf = Buffer.from(await response.arrayBuffer());
    if (buf.length < 16 || buf.length > MAX_IMAGE_BYTES) return null;
    return buf;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Load a look photo from a data URL, public path, local storage, or http(s). */
export async function loadCreatorOgImageBytes(src: string): Promise<Buffer | null> {
  const value = src.trim();
  if (!value) return null;
  if (value.startsWith("data:")) return decodeDataUrl(value);
  if (value.startsWith("/storage/")) {
    try {
      const stored = await localStorage().get(value.slice("/storage/".length));
      if (!stored?.body?.byteLength) return null;
      return Buffer.from(stored.body);
    } catch {
      return null;
    }
  }
  if (value.startsWith("/")) return readPublicBytes(value);
  if (/^https?:\/\//i.test(value)) return fetchRemoteBytes(value);
  return null;
}

async function coverCrop(bytes: Buffer, width: number, height: number): Promise<Buffer | null> {
  try {
    const mask = Buffer.from(
      `<svg width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="12" fill="#fff"/></svg>`,
    );
    return await sharp(bytes, { failOn: "none" })
      .rotate()
      .resize(width, height, { fit: "cover", position: "centre" })
      .ensureAlpha()
      .composite([{ input: mask, blend: "dest-in" }])
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}

export async function readCreatorOgFallback(): Promise<RenderedCreatorOg> {
  const body = (await readPublicBytes(CREATOR_OG_FALLBACK_PATH)) ?? Buffer.alloc(0);
  if (body.length < 16) {
    const png = await sharp({
      create: { width: CREATOR_OG_WIDTH, height: CREATOR_OG_HEIGHT, channels: 3, background: "#FFFFFF" },
    })
      .png()
      .toBuffer();
    return { body: png, contentType: "image/png", etag: etagFor(png), fallback: true };
  }
  return { body, contentType: "image/jpeg", etag: etagFor(body), fallback: true };
}

export async function renderCreatorOgCard(
  input: CreatorOgCardInput,
  options?: { omitText?: boolean },
): Promise<RenderedCreatorOg> {
  const preferred = creatorOgLayoutKind(input.lookCount);
  const take = preferred === "three" ? 3 : preferred === "two" ? 2 : preferred === "one" ? 1 : 0;
  const loaded: Buffer[] = [];
  for (const look of input.looks.slice(0, take)) {
    const bytes = await loadCreatorOgImageBytes(look.imageSrc);
    if (bytes) loaded.push(bytes);
  }
  const layout = resolveCreatorOgLayout(input.lookCount, loaded.length);
  const photos = loaded.slice(0, layout === "three" ? 3 : layout === "two" ? 2 : layout === "one" ? 1 : 0);
  const slots = creatorOgPhotoSlots(layout);
  const overlay = creatorOgSvg(input, layout, options);
  const composites: OverlayOptions[] = [];
  for (let index = 0; index < photos.length; index += 1) {
    const slot = slots[index];
    const photo = photos[index];
    if (!slot || !photo) continue;
    const cropped = await coverCrop(photo, slot.w, slot.h);
    if (!cropped) continue;
    composites.push({ input: cropped, left: slot.x, top: slot.y });
  }
  const body = await sharp(Buffer.from(overlay))
    .resize(CREATOR_OG_WIDTH, CREATOR_OG_HEIGHT)
    .composite(composites)
    .png({ compressionLevel: 9 })
    .toBuffer();
  return { body, contentType: "image/png", etag: etagFor(body), fallback: false };
}

export function lookImageSrc(look: { imageSrc: string; images?: { jpeg?: { card?: string }; card?: string } }): string {
  return look.images?.jpeg?.card || look.images?.card || look.imageSrc || "";
}
