/** Story-ready 1080×1920 share cards. Pure layout and SVG; no I/O. */

import { escapeXml, truncateOgText } from "./creator-card.ts";

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;
export const STORY_SAFE_TOP = 220;
export const STORY_SAFE_BOTTOM = 1640;
export const STORY_CANVAS = "#FFFFFF";
export const STORY_WELL = "#F4F4F4";
export const STORY_INK = "#111111";
export const STORY_RADIUS = 12;
export const STORY_HOST = "thelooktag.com";

export const STORY_DISPLAY_FONT = "Playfair Display";
export const STORY_SANS_FONT = "Figtree";

export type StoryPiece = {
  brand?: string;
  name?: string;
};

export type StoryLookCardInput = {
  id: string;
  title: string;
  handle?: string | null;
  pieces?: readonly StoryPiece[];
};

export type StoryCreatorCardInput = {
  displayName: string;
  handle: string;
  lookCount: number;
  looks?: readonly { imageSrc?: string }[];
};

export type StorySlot = { x: number; y: number; w: number; h: number };

export type StoryCreatorLayout = "collage" | "pair" | "single" | "monogram";

export type StorySvgOptions = { omitText?: boolean };

const COL_X = 96;
const COL_R = 984;

/** Look cover: 552×736, r12, centred. */
export const STORY_LOOK_PHOTO: StorySlot = { x: 264, y: 313, w: 552, h: 736 };

export const STORY_LOOK_TEXT_Y = {
  kicker: 272,
  title: 1148,
  titleStep: 70,
  handle: 1280,
  piece: 1346,
  pieceStep: 44,
  footerRule: 1536,
  footer: 1590,
} as const;

export function storyCreatorLayout(lookCount: number): StoryCreatorLayout {
  if (lookCount >= 3) return "collage";
  if (lookCount === 2) return "pair";
  if (lookCount === 1) return "single";
  return "monogram";
}

/** Editorial slots. Photos only; the monogram layout has none. */
export function storyCreatorSlots(layout: StoryCreatorLayout): StorySlot[] {
  if (layout === "collage") {
    const large = { x: 74, y: 317, w: 612, h: 816 };
    const smallX = large.x + large.w + 20;
    return [large, { x: smallX, y: 317, w: 300, h: 400 }, { x: smallX, y: 733, w: 300, h: 400 }];
  }
  if (layout === "pair") {
    return [
      { x: 92, y: 317, w: 440, h: 587 },
      { x: 548, y: 381, w: 440, h: 587 },
    ];
  }
  if (layout === "single") {
    return [{ x: 240, y: 362, w: 600, h: 800 }];
  }
  return [];
}

export const STORY_CREATOR_SINGLE_WELL: StorySlot = { x: 96, y: 317, w: 888, h: 890 };

export function storyPieceLine(piece: StoryPiece): string {
  const brand = piece.brand?.trim() ?? "";
  const name = piece.name?.trim() ?? "";
  if (brand && name && brand.toLowerCase() !== name.toLowerCase()) return `${brand} · ${name}`;
  return brand || name;
}

/** Up to 4 de-duplicated pin-order lines. Price is never read. */
export function storyPieceLines(pieces: readonly StoryPiece[] | undefined): string[] {
  const lines: string[] = [];
  const seen = new Set<string>();
  for (const piece of pieces ?? []) {
    const line = storyPieceLine(piece);
    if (!line) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(line);
    if (lines.length === 4) break;
  }
  return lines;
}

export function storyHandle(handle: string | null | undefined): string {
  return (handle ?? "").trim().replace(/^@/, "");
}

export function storyLookPath(input: Pick<StoryLookCardInput, "id" | "handle">): string {
  const handle = storyHandle(input.handle);
  if (handle) return `/${handle}`;
  return `/looks/${input.id}`;
}

export function storyLookFooter(input: Pick<StoryLookCardInput, "id" | "handle">): string {
  return `${STORY_HOST}${storyLookPath(input)}`;
}

export function storyCreatorFooter(input: Pick<StoryCreatorCardInput, "handle" | "lookCount">): string {
  const url = `${STORY_HOST}/${storyHandle(input.handle)}`;
  if (input.lookCount <= 0) return url;
  return `Shop my looks · ${url}`;
}

export function storyAbsoluteUrl(path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `https://${STORY_HOST}${clean}`;
}

export function storyDownloadName(handleOrId: string): string {
  const slug = handleOrId
    .trim()
    .replace(/^@/, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `looktag-${slug || "look"}-story.png`;
}

export function storyStickerHint(path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `Post it to your Story, then add a link sticker with ${STORY_HOST}${clean}`;
}

export function storyLookImageSrc(look: {
  imageSrc?: string;
  images?: { jpeg?: { detail?: string; card?: string }; card?: string };
}): string {
  return look.images?.jpeg?.detail || look.images?.jpeg?.card || look.images?.card || look.imageSrc || "";
}

export function storyMonogramLetter(displayName: string): string {
  const trimmed = displayName.trim();
  const char = [...trimmed][0] ?? "L";
  return char.toLocaleUpperCase();
}

export function storyTitleLines(title: string): string[] {
  const text = truncateOgText((title || "Untitled look").replace(/\s+/g, " ").trim() || "Untitled look", 52);
  if (text.length <= 26) return [text];
  const cut = text.lastIndexOf(" ", 26);
  const at = cut >= 10 ? cut : 26;
  const first = text.slice(0, at).trim();
  let second = text.slice(at).trim();
  if (second.length > 26) second = truncateOgText(second, 26);
  return second ? [first, second] : [first];
}

function svgOpen(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${STORY_WIDTH}" height="${STORY_HEIGHT}" viewBox="0 0 ${STORY_WIDTH} ${STORY_HEIGHT}">
  <rect width="${STORY_WIDTH}" height="${STORY_HEIGHT}" fill="${STORY_CANVAS}"/>`;
}

function text(
  value: string,
  x: number,
  y: number,
  opts: { font: string; size: number; weight?: number; anchor?: "start" | "middle" | "end"; opacity?: number; spacing?: number },
): string {
  const anchor = opts.anchor && opts.anchor !== "start" ? ` text-anchor="${opts.anchor}"` : "";
  const opacity = opts.opacity != null && opts.opacity < 1 ? ` fill-opacity="${opts.opacity}"` : "";
  const spacing = opts.spacing != null ? ` letter-spacing="${opts.spacing}"` : "";
  const weight = opts.weight != null ? ` font-weight="${opts.weight}"` : "";
  return `<text x="${x}" y="${y}" fill="${STORY_INK}" font-family="${opts.font}" font-size="${opts.size}"${weight}${anchor}${opacity}${spacing}>${escapeXml(value)}</text>`;
}

function kicker(y: number, omit: boolean): string {
  if (omit) return "";
  return text("LOOKTAG", STORY_WIDTH / 2, y, {
    font: STORY_SANS_FONT,
    size: 24,
    weight: 600,
    anchor: "middle",
    spacing: 8.2,
  });
}

function pieceLineSvg(line: string, y: number): string {
  const dot = line.indexOf(" · ");
  const shared = `x="${STORY_WIDTH / 2}" y="${y}" fill="${STORY_INK}" fill-opacity="0.6" font-family="${STORY_SANS_FONT}" font-size="29" text-anchor="middle"`;
  if (dot <= 0) {
    return `<text ${shared} font-weight="500">${escapeXml(line)}</text>`;
  }
  return `<text ${shared}><tspan font-weight="600">${escapeXml(line.slice(0, dot))}</tspan><tspan font-weight="500">${escapeXml(line.slice(dot))}</tspan></text>`;
}

function rule(y: number): string {
  return `<line x1="${COL_X}" y1="${y}" x2="${COL_R}" y2="${y}" stroke="${STORY_INK}" stroke-opacity="0.16" stroke-width="1"/>`;
}

export function storyLookSvg(input: StoryLookCardInput, options?: StorySvgOptions): string {
  const omit = options?.omitText === true;
  const handle = storyHandle(input.handle);
  const pieces = storyPieceLines(input.pieces);
  const titles = storyTitleLines(input.title);
  const photo = STORY_LOOK_PHOTO;
  const parts = [
    svgOpen(),
    `<rect x="${photo.x}" y="${photo.y}" width="${photo.w}" height="${photo.h}" rx="${STORY_RADIUS}" fill="${STORY_WELL}"/>`,
    kicker(STORY_LOOK_TEXT_Y.kicker, omit),
  ];
  if (!omit) {
    titles.forEach((line, index) => {
      parts.push(
        text(line, STORY_WIDTH / 2, STORY_LOOK_TEXT_Y.title + index * STORY_LOOK_TEXT_Y.titleStep, {
          font: STORY_DISPLAY_FONT,
          size: 64,
          weight: 500,
          anchor: "middle",
        }),
      );
    });
    if (handle) {
      parts.push(
        text(`@${handle}`, STORY_WIDTH / 2, STORY_LOOK_TEXT_Y.handle, {
          font: STORY_SANS_FONT,
          size: 34,
          weight: 500,
          anchor: "middle",
          opacity: 0.6,
        }),
      );
    }
    pieces.forEach((line, index) => {
      parts.push(pieceLineSvg(line, STORY_LOOK_TEXT_Y.piece + index * STORY_LOOK_TEXT_Y.pieceStep));
    });
    parts.push(rule(STORY_LOOK_TEXT_Y.footerRule));
    parts.push(
      text("Looktag", COL_X, STORY_LOOK_TEXT_Y.footer, {
        font: STORY_DISPLAY_FONT,
        size: 36,
        weight: 500,
      }),
    );
    parts.push(
      text(storyLookFooter(input), COL_R, STORY_LOOK_TEXT_Y.footer, {
        font: STORY_SANS_FONT,
        size: 30,
        weight: 500,
        anchor: "end",
      }),
    );
  }
  parts.push("</svg>");
  return parts.filter(Boolean).join("\n");
}

const CREATOR_CHROME = {
  collage: { avatar: 1181, name: 1390, handle: 1448 },
  pair: { avatar: 1020, name: 1228, handle: 1286 },
  single: { avatar: 1255, name: 1464, handle: 1520 },
  monogram: { avatar: 700, name: 1130, handle: 1190 },
} as const;

export function storyCreatorSvg(input: StoryCreatorCardInput, options?: StorySvgOptions): string {
  const omit = options?.omitText === true;
  const layout = storyCreatorLayout(input.lookCount);
  const slots = storyCreatorSlots(layout);
  const handle = storyHandle(input.handle);
  const name = truncateOgText(input.displayName.trim() || "Creator", 18);
  const parts = [svgOpen()];
  if (layout === "single") {
    const well = STORY_CREATOR_SINGLE_WELL;
    parts.push(
      `<rect x="${well.x}" y="${well.y}" width="${well.w}" height="${well.h}" rx="${STORY_RADIUS}" fill="${STORY_WELL}"/>`,
    );
  } else if (layout === "monogram") {
    parts.push(
      `<rect x="72" y="244" width="936" height="1372" rx="${STORY_RADIUS}" fill="none" stroke="${STORY_INK}" stroke-opacity="0.12"/>`,
    );
    parts.push(`<rect x="400" y="700" width="280" height="280" rx="${STORY_RADIUS}" fill="${STORY_WELL}"/>`);
  } else {
    for (const slot of slots) {
      parts.push(
        `<rect x="${slot.x}" y="${slot.y}" width="${slot.w}" height="${slot.h}" rx="${STORY_RADIUS}" fill="${STORY_WELL}"/>`,
      );
    }
  }
  if (layout === "collage" || layout === "pair" || layout === "single") {
    const y = CREATOR_CHROME[layout].avatar;
    parts.push(`<rect x="492" y="${y}" width="96" height="96" rx="${STORY_RADIUS}" fill="${STORY_WELL}"/>`);
  }
  const kickerY = layout === "monogram" ? 328 : 272;
  parts.push(kicker(kickerY, omit));
  if (!omit) {
    const chrome = CREATOR_CHROME[layout];
    if (layout === "monogram") {
      parts.push(
        text(storyMonogramLetter(name), STORY_WIDTH / 2, 868, {
          font: STORY_DISPLAY_FONT,
          size: 150,
          weight: 500,
          anchor: "middle",
        }),
      );
    } else {
      parts.push(
        text(storyMonogramLetter(name), STORY_WIDTH / 2, chrome.avatar + 64, {
          font: STORY_DISPLAY_FONT,
          size: 42,
          weight: 500,
          anchor: "middle",
        }),
      );
    }
    parts.push(
      text(name, STORY_WIDTH / 2, chrome.name, {
        font: STORY_DISPLAY_FONT,
        size: 92,
        weight: 500,
        anchor: "middle",
      }),
    );
    parts.push(
      text(`@${handle}`, STORY_WIDTH / 2, chrome.handle, {
        font: STORY_SANS_FONT,
        size: 34,
        weight: 500,
        anchor: "middle",
        opacity: 0.6,
      }),
    );
    const footerY = layout === "monogram" ? 1548 : 1596;
    const ruleY = layout === "monogram" ? 1504 : 1540;
    parts.push(rule(ruleY));
    if (input.lookCount <= 0) {
      parts.push(
        text(storyCreatorFooter(input), STORY_WIDTH / 2, footerY, {
          font: STORY_SANS_FONT,
          size: 30,
          weight: 500,
          anchor: "middle",
        }),
      );
    } else {
      const url = `${STORY_HOST}/${handle}`;
      parts.push(
        `<text x="${STORY_WIDTH / 2}" y="${footerY}" fill="${STORY_INK}" font-family="${STORY_SANS_FONT}" font-size="30" text-anchor="middle"><tspan font-weight="600">Shop my looks</tspan><tspan font-weight="500"> · ${escapeXml(url)}</tspan></text>`,
      );
    }
  }
  parts.push("</svg>");
  return parts.filter(Boolean).join("\n");
}

/** Baselines of `<text y="…">` nodes. Used to keep type inside the safe zone. */
export function storyTextBaselines(svg: string): number[] {
  const ys: number[] = [];
  for (const match of svg.matchAll(/<text\b[^>]*>/g)) {
    const y = /\sy="([\d.]+)"/.exec(match[0]);
    if (y) ys.push(Number(y[1]));
  }
  return ys;
}
