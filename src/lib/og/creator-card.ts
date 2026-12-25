/** Editorial 1200×630 creator share card. Pure layout and SVG; no I/O. */

export const CREATOR_OG_WIDTH = 1200;
export const CREATOR_OG_HEIGHT = 630;
export const CREATOR_OG_CACHE_CONTROL = "public, max-age=300, stale-while-revalidate=3600";
export const CREATOR_OG_FALLBACK_PATH = "/og.jpg";

export const CREATOR_OG_SURFACE = "#FFFFFF";
export const CREATOR_OG_SURFACE_MUTED = "#F4F4F4";
export const CREATOR_OG_INK = "#111111";

const DISPLAY_FONT = "Playfair Display";
const SANS_FONT = "Figtree";

export type CreatorOgLook = {
  imageSrc: string;
};

export type CreatorOgCardInput = {
  displayName: string;
  handle: string;
  lookCount: number;
  looks: readonly CreatorOgLook[];
};

export type CreatorOgSlot = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type CreatorOgLayoutKind = "strip" | "fallback";

export function creatorOgImagePath(handle: string): string {
  return `/og/creator/${encodeURIComponent(handle)}.png`;
}

export function creatorOgImageAlt(displayName: string, handle: string): string {
  return `${displayName} (@${handle}) on Looktag`;
}

export function creatorOgLayoutKind(lookCount: number): CreatorOgLayoutKind {
  return lookCount >= 3 ? "strip" : "fallback";
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function truncateOgText(value: string, max: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

/** 3:4 slots. Strip uses three equal portraits; fallback uses up to two larger ones. */
export function creatorOgPhotoSlots(kind: CreatorOgLayoutKind, photoCount: number): CreatorOgSlot[] {
  if (kind === "strip") {
    const w = 336;
    const h = 448;
    const gap = 18;
    const total = w * 3 + gap * 2;
    const x0 = Math.round((CREATOR_OG_WIDTH - total) / 2);
    const y = 150;
    return [0, 1, 2].map((index) => ({ x: x0 + index * (w + gap), y, w, h }));
  }
  const count = Math.min(2, Math.max(0, photoCount));
  if (count === 0) return [];
  const w = 252;
  const h = 336;
  const gap = 16;
  const total = w * count + gap * (count - 1);
  const x0 = CREATOR_OG_WIDTH - 56 - total;
  const y = 168;
  return Array.from({ length: count }, (_, index) => ({ x: x0 + index * (w + gap), y, w, h }));
}

function lookCountLabel(lookCount: number): string {
  if (lookCount <= 0) return "Looks on Looktag";
  return `${lookCount} ${lookCount === 1 ? "look" : "looks"}`;
}

/** SVG text and chrome. Photos are composited separately so type stays sharp. */
export function creatorOgSvg(
  input: CreatorOgCardInput,
  photoCount: number,
  kind: CreatorOgLayoutKind = creatorOgLayoutKind(input.lookCount),
  options?: { omitText?: boolean },
): string {
  const name = escapeXml(truncateOgText(input.displayName || "Creator", kind === "strip" ? 42 : 28));
  const handle = escapeXml(`@${input.handle}`);
  const count = escapeXml(lookCountLabel(input.lookCount));
  const slots = creatorOgPhotoSlots(kind, photoCount);
  const wells = slots
    .map(
      (slot) =>
        `<rect x="${slot.x}" y="${slot.y}" width="${slot.w}" height="${slot.h}" rx="8" fill="${CREATOR_OG_SURFACE_MUTED}"/>`,
    )
    .join("");
  const type = options?.omitText
    ? ""
    : kind === "strip"
      ? `<text x="48" y="58" fill="${CREATOR_OG_INK}" font-family="${SANS_FONT}" font-size="18" font-weight="600" letter-spacing="3.2">LOOKTAG</text>
  <text x="1152" y="58" fill="${CREATOR_OG_INK}" font-family="${SANS_FONT}" font-size="18" text-anchor="end">${handle}</text>
  <text x="48" y="118" fill="${CREATOR_OG_INK}" font-family="${DISPLAY_FONT}" font-size="44">${name}</text>`
      : `<text x="56" y="72" fill="${CREATOR_OG_INK}" font-family="${SANS_FONT}" font-size="18" font-weight="600" letter-spacing="3.2">LOOKTAG</text>
  <text x="56" y="268" fill="${CREATOR_OG_INK}" font-family="${DISPLAY_FONT}" font-size="64">${name}</text>
  <text x="56" y="324" fill="${CREATOR_OG_INK}" font-family="${SANS_FONT}" font-size="26">${handle}</text>
  <text x="56" y="368" fill="${CREATOR_OG_INK}" font-family="${SANS_FONT}" font-size="20">${count}</text>`;

  if (kind === "strip") {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${CREATOR_OG_WIDTH}" height="${CREATOR_OG_HEIGHT}" viewBox="0 0 ${CREATOR_OG_WIDTH} ${CREATOR_OG_HEIGHT}">
  <rect width="${CREATOR_OG_WIDTH}" height="${CREATOR_OG_HEIGHT}" fill="${CREATOR_OG_SURFACE}"/>
  ${type}
  ${wells}
</svg>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${CREATOR_OG_WIDTH}" height="${CREATOR_OG_HEIGHT}" viewBox="0 0 ${CREATOR_OG_WIDTH} ${CREATOR_OG_HEIGHT}">
  <rect width="${CREATOR_OG_WIDTH}" height="${CREATOR_OG_HEIGHT}" fill="${CREATOR_OG_SURFACE}"/>
  <rect x="0" y="0" width="16" height="${CREATOR_OG_HEIGHT}" fill="${CREATOR_OG_SURFACE_MUTED}"/>
  ${type}
  ${wells}
</svg>`;
}
