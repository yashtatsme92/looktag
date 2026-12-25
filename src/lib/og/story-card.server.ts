import { installBundledFonts } from "./install-fonts.ts";
import { createHash } from "node:crypto";
import sharp, { type OverlayOptions } from "sharp";
import { assertPublicHttpsUrl, hostnameIsBlocked, type SafeFetchLookup } from "../net/safe-fetch.ts";
import { loadCreatorOgImageBytes } from "./creator-card.server.ts";
import {
  STORY_HEIGHT,
  STORY_RADIUS,
  STORY_WIDTH,
  storyCreatorLayout,
  storyCreatorSlots,
  storyCreatorSvg,
  storyLookSvg,
  STORY_LOOK_PHOTO,
  type StoryCreatorCardInput,
  type StoryLookCardInput,
  type StorySlot,
  type StorySvgOptions,
} from "./story-card.ts";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 4000;
const MAX_REDIRECTS = 3;

export type RenderedStoryCard = {
  body: Buffer;
  contentType: "image/png";
  etag: string;
};

export type StoryImageLoadOptions = {
  fetch?: typeof fetch;
  lookup?: SafeFetchLookup;
};

function etagFor(body: Buffer): string {
  return `"${createHash("sha1").update(body).digest("hex")}"`;
}

async function roundedCover(bytes: Buffer, width: number, height: number): Promise<Buffer | null> {
  try {
    const cropped = await sharp(bytes, { failOn: "none" })
      .rotate()
      .resize(width, height, { fit: "cover", position: "centre" })
      .png()
      .toBuffer();
    const mask = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="${STORY_RADIUS}" ry="${STORY_RADIUS}" fill="#fff"/></svg>`,
    );
    return await sharp(cropped).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  } catch {
    return null;
  }
}

async function fetchPublicHttps(raw: string, options?: StoryImageLoadOptions): Promise<Buffer | null> {
  const fetchImpl = options?.fetch ?? globalThis.fetch;
  const lookup = options?.lookup;
  let current = raw.trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      let parsed: URL;
      try {
        parsed = new URL(current);
      } catch {
        return null;
      }
      if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
      if (hostnameIsBlocked(parsed.hostname)) return null;
      try {
        parsed = await assertPublicHttpsUrl(parsed, lookup);
      } catch {
        return null;
      }
      let response: Response;
      try {
        response = await fetchImpl(parsed.toString(), { redirect: "manual", signal: controller.signal });
      } catch {
        return null;
      }
      if (response.status >= 300 && response.status < 400) {
        if (hop === MAX_REDIRECTS) return null;
        const location = response.headers.get("location");
        if (!location) return null;
        current = new URL(location, parsed).toString();
        continue;
      }
      if (!response.ok) return null;
      const type = response.headers.get("content-type") || "";
      if (type && !/^image\//i.test(type) && !/octet-stream/i.test(type)) return null;
      const buf = Buffer.from(await response.arrayBuffer());
      if (buf.length < 16 || buf.length > MAX_IMAGE_BYTES) return null;
      return buf;
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Look and creator photos. Remote https URLs must be public; redirects are re-checked. */
export async function loadStoryImageBytes(src: string, options?: StoryImageLoadOptions): Promise<Buffer | null> {
  const value = src.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return fetchPublicHttps(value, options);
  return loadCreatorOgImageBytes(value);
}

async function compositePhotos(svg: string, slots: StorySlot[], sources: readonly (string | undefined)[]): Promise<Buffer> {
  const composites: OverlayOptions[] = [];
  const count = Math.min(slots.length, sources.length);
  for (let index = 0; index < count; index += 1) {
    const slot = slots[index];
    const src = sources[index];
    if (!slot || !src) continue;
    const bytes = await loadStoryImageBytes(src);
    if (!bytes) continue;
    const rounded = await roundedCover(bytes, slot.w, slot.h);
    if (!rounded) continue;
    composites.push({ input: rounded, left: slot.x, top: slot.y });
  }
  return sharp(Buffer.from(svg))
    .resize(STORY_WIDTH, STORY_HEIGHT)
    .composite(composites)
    .png({ compressionLevel: 9 })
    .toBuffer();
}

export async function renderStoryLookCard(
  input: StoryLookCardInput,
  options?: StorySvgOptions & { imageSrc?: string },
): Promise<RenderedStoryCard> {
  installBundledFonts();
  const svg = storyLookSvg(input, options);
  const sources = options?.omitText ? [] : [options?.imageSrc ?? ""];
  const body = await compositePhotos(svg, sources[0] ? [STORY_LOOK_PHOTO] : [], sources);
  return { body, contentType: "image/png", etag: etagFor(body) };
}

export async function renderStoryCreatorCard(
  input: StoryCreatorCardInput,
  options?: StorySvgOptions,
): Promise<RenderedStoryCard> {
  installBundledFonts();
  const svg = storyCreatorSvg(input, options);
  const layout = storyCreatorLayout(input.lookCount);
  const slots = options?.omitText ? [] : storyCreatorSlots(layout);
  const sources = (input.looks ?? []).map((look) => look.imageSrc);
  const body = await compositePhotos(svg, slots, sources);
  return { body, contentType: "image/png", etag: etagFor(body) };
}
