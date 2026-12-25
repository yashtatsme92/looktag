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

export type CreatorOgLayoutKind = "three" | "two" | "one" | "zero";

export function creatorOgImagePath(handle: string): string {
  return `/og/creator/${encodeURIComponent(handle)}.png`;
}

export function creatorOgImageAlt(displayName: string, handle: string): string {
  return `${displayName} (@${handle}) on Looktag`;
}

export function creatorOgLayoutKind(lookCount: number): CreatorOgLayoutKind {
  if (lookCount >= 3) return "three";
  if (lookCount === 2) return "two";
  if (lookCount === 1) return "one";
  return "zero";
}

/** Pick a layout from how many photos actually loaded. Never invent empty frames. */
export function resolveCreatorOgLayout(lookCount: number, loadedCount: number): CreatorOgLayoutKind {
  if (lookCount <= 0 || loadedCount <= 0) return "zero";
  if (lookCount >= 3 && loadedCount >= 3) return "three";
  if (lookCount >= 2 && loadedCount >= 2) return "two";
  return "one";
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

/** 3:4 slots. Three-up is staggered; two and one sit in the right-hand panel. */
export function creatorOgPhotoSlots(kind: CreatorOgLayoutKind): CreatorOgSlot[] {
  if (kind === "three") {
    const w = 225;
    const h = 300;
    const gap = 12;
    const panelX = 420;
    const total = w * 3 + gap * 2;
    const x0 = panelX + Math.round((CREATOR_OG_WIDTH - panelX - total) / 2);
    const baseline = 165;
    return [
      { x: x0, y: baseline + 26, w, h },
      { x: x0 + w + gap, y: baseline - 26, w, h },
      { x: x0 + (w + gap) * 2, y: baseline + 26, w, h },
    ];
  }
  if (kind === "two") {
    const w = 338;
    const h = 450;
    const gap = 20;
    const panelX = 450;
    const total = w * 2 + gap;
    const x0 = panelX + Math.round((CREATOR_OG_WIDTH - panelX - total) / 2);
    const y = Math.round((CREATOR_OG_HEIGHT - h) / 2);
    return [
      { x: x0, y, w, h },
      { x: x0 + w + gap, y, w, h },
    ];
  }
  if (kind === "one") {
    const w = 338;
    const h = 450;
    const panelX = 620;
    const x = panelX + Math.round((CREATOR_OG_WIDTH - panelX - w) / 2);
    const y = Math.round((CREATOR_OG_HEIGHT - h) / 2);
    return [{ x, y, w, h }];
  }
  return [];
}

function columnWidth(kind: CreatorOgLayoutKind): number {
  if (kind === "three") return 420;
  if (kind === "two") return 450;
  if (kind === "one") return 620;
  return CREATOR_OG_WIDTH;
}

function wrapName(name: string, maxWidth: number): { size: number; lines: string[] } {
  const clean = name.trim() || "Creator";
  for (const size of [68, 56, 48]) {
    const maxChars = Math.max(4, Math.floor(maxWidth / (size * 0.5)));
    const words = clean.split(/\s+/);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length <= maxChars) current = next;
      else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    if (lines.length <= 2) return { size, lines };
  }
  const maxChars = Math.max(4, Math.floor(maxWidth / 24));
  return { size: 48, lines: [clean.slice(0, maxChars), clean.slice(maxChars)].filter(Boolean).slice(0, 2) };
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = (parts.length ? parts : ["L"]).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "");
  return letters.join("") || "L";
}

function textBlock(lines: string[], x: number, y: number, size: number, family: string, fill: string, anchor = "start"): string {
  return lines
    .map((line, index) => {
      const dy = y + index * Math.round(size * 1.05);
      return `<text x="${x}" y="${dy}" fill="${fill}" font-family="${family}" font-size="${size}" text-anchor="${anchor}">${escapeXml(line)}</text>`;
    })
    .join("");
}

/** SVG text and chrome. Photos are composited separately so type stays sharp. */
export function creatorOgSvg(
  input: CreatorOgCardInput,
  kind: CreatorOgLayoutKind = creatorOgLayoutKind(input.lookCount),
  options?: { omitText?: boolean },
): string {
  const omit = options?.omitText === true;
  const muted = "rgba(17,17,17,0.6)";
  const url = `thelooktag.com/${input.handle}`;
  const slots = creatorOgPhotoSlots(kind);
  if (kind === "zero") {
    const name = wrapName(input.displayName || "Creator", 880);
    const mark = initials(input.displayName || "Creator");
    const tile = 132;
    const tileX = Math.round((CREATOR_OG_WIDTH - tile) / 2);
    const tileY = 148;
    const nameSize = name.lines.length > 1 ? 56 : 76;
    const nameY = tileY + tile + 78;
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${CREATOR_OG_WIDTH}" height="${CREATOR_OG_HEIGHT}" viewBox="0 0 ${CREATOR_OG_WIDTH} ${CREATOR_OG_HEIGHT}">
  <rect width="${CREATOR_OG_WIDTH}" height="${CREATOR_OG_HEIGHT}" fill="${CREATOR_OG_SURFACE}"/>
  <rect x="28" y="28" width="${CREATOR_OG_WIDTH - 56}" height="${CREATOR_OG_HEIGHT - 56}" rx="12" fill="none" stroke="${CREATOR_OG_INK}" stroke-opacity="0.12"/>
  <rect x="${tileX}" y="${tileY}" width="${tile}" height="${tile}" rx="12" fill="${CREATOR_OG_SURFACE_MUTED}"/>
  ${omit ? "" : `<text x="${CREATOR_OG_WIDTH / 2}" y="${tileY + 82}" fill="${CREATOR_OG_INK}" font-family="${DISPLAY_FONT}" font-size="52" text-anchor="middle">${escapeXml(mark)}</text>
  ${textBlock(name.lines, CREATOR_OG_WIDTH / 2, nameY, nameSize, DISPLAY_FONT, CREATOR_OG_INK, "middle")}
  <text x="${CREATOR_OG_WIDTH / 2}" y="${nameY + name.lines.length * Math.round(nameSize * 1.05) + 16}" fill="${muted}" font-family="${SANS_FONT}" font-size="28" text-anchor="middle">${escapeXml(`@${input.handle}`)}</text>
  <text x="72" y="568" fill="${CREATOR_OG_INK}" font-family="${DISPLAY_FONT}" font-size="30">Looktag</text>
  <text x="1128" y="568" fill="${muted}" font-family="${SANS_FONT}" font-size="20" text-anchor="end">${escapeXml(url)}</text>`}
</svg>`;
  }

  const column = columnWidth(kind);
  const name = wrapName(input.displayName || "Creator", column - 108);
  const wells = slots
    .map((slot) => `<rect x="${slot.x}" y="${slot.y}" width="${slot.w}" height="${slot.h}" rx="12" fill="${CREATOR_OG_SURFACE_MUTED}"/>`)
    .join("");
  const nameY = 168;
  const afterName = nameY + name.lines.length * Math.round(name.size * 1.05) + 36;
  const shop = `Shop the looks · ${input.lookCount} ${input.lookCount === 1 ? "look" : "looks"}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${CREATOR_OG_WIDTH}" height="${CREATOR_OG_HEIGHT}" viewBox="0 0 ${CREATOR_OG_WIDTH} ${CREATOR_OG_HEIGHT}">
  <rect width="${CREATOR_OG_WIDTH}" height="${CREATOR_OG_HEIGHT}" fill="${CREATOR_OG_SURFACE}"/>
  <rect x="${column}" y="0" width="${CREATOR_OG_WIDTH - column}" height="${CREATOR_OG_HEIGHT}" fill="${CREATOR_OG_SURFACE_MUTED}"/>
  <line x1="${column}" y1="0" x2="${column}" y2="${CREATOR_OG_HEIGHT}" stroke="${CREATOR_OG_INK}" stroke-opacity="0.1"/>
  ${omit ? "" : `<text x="72" y="72" fill="${CREATOR_OG_INK}" font-family="${DISPLAY_FONT}" font-size="30">Looktag</text>
  ${textBlock(name.lines, 72, nameY, name.size, DISPLAY_FONT, CREATOR_OG_INK)}
  <text x="72" y="${afterName}" fill="${muted}" font-family="${SANS_FONT}" font-size="28">${escapeXml(`@${input.handle}`)}</text>`}
  <line x1="72" y1="${afterName + 24}" x2="${Math.max(180, column - 36)}" y2="${afterName + 24}" stroke="${CREATOR_OG_INK}" stroke-opacity="0.12"/>
  ${omit ? "" : `<text x="72" y="${afterName + 60}" fill="${CREATOR_OG_INK}" font-family="${SANS_FONT}" font-size="24">${escapeXml(shop)}</text>
  <text x="72" y="586" fill="${muted}" font-family="${SANS_FONT}" font-size="20">${escapeXml(url)}</text>`}
  ${wells}
</svg>`;
}
