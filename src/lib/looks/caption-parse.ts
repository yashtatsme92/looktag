/**
 * On-device Instagram caption parser. Pure: no network, no AI, no storage.
 * Instagram URLs are never returned as product links, and no output field
 * keeps a price, percent-off, or discount code.
 */
import { RETAILERS } from "./retailers.ts";

export type CaptionSuggestion = {
  name: string;
  brand: string;
  handle?: string;
  retailerId?: string;
  url?: string;
  source: "label" | "mention" | "brand" | "link";
};

export type CaptionParseResult = {
  title: string;
  cleanedCaption: string;
  suggestions: CaptionSuggestion[];
  links: string[];
};

const MAX_INPUT = 4000;
const MAX_TITLE = 80;
const MAX_SUGGESTIONS = 8;
const MAX_LINKS = 8;

const PIECES: Array<{ word: string; name: string }> = [
  { word: "sunglasses", name: "Sunglasses" },
  { word: "sonnenbrille", name: "Sonnenbrille" },
  { word: "strickjacke", name: "Strickjacke" },
  { word: "jewellery", name: "Jewellery" },
  { word: "jewelry", name: "Jewelry" },
  { word: "cardigan", name: "Cardigan" },
  { word: "trousers", name: "Trousers" },
  { word: "sneakers", name: "Sneakers" },
  { word: "pullover", name: "Pullover" },
  { word: "loafer", name: "Loafers" },
  { word: "loafers", name: "Loafers" },
  { word: "sweater", name: "Sweater" },
  { word: "oberteil", name: "Oberteil" },
  { word: "stiefel", name: "Stiefel" },
  { word: "sneaker", name: "Sneakers" },
  { word: "jacket", name: "Jacket" },
  { word: "blazer", name: "Blazer" },
  { word: "shorts", name: "Shorts" },
  { word: "mantel", name: "Mantel" },
  { word: "schuhe", name: "Schuhe" },
  { word: "jacke", name: "Jacke" },
  { word: "kleid", name: "Kleid" },
  { word: "tasche", name: "Tasche" },
  { word: "gürtel", name: "Gürtel" },
  { word: "guertel", name: "Gürtel" },
  { word: "schmuck", name: "Schmuck" },
  { word: "strick", name: "Strick" },
  { word: "hosen", name: "Hosen" },
  { word: "boots", name: "Boots" },
  { word: "dress", name: "Dress" },
  { word: "skirt", name: "Skirt" },
  { word: "jeans", name: "Jeans" },
  { word: "shirt", name: "Shirt" },
  { word: "scarf", name: "Scarf" },
  { word: "pants", name: "Pants" },
  { word: "watch", name: "Watch" },
  { word: "hemd", name: "Hemd" },
  { word: "hose", name: "Hose" },
  { word: "rock", name: "Rock" },
  { word: "coat", name: "Coat" },
  { word: "knit", name: "Knit" },
  { word: "belt", name: "Belt" },
  { word: "schal", name: "Schal" },
  { word: "shoes", name: "Shoes" },
  { word: "bag", name: "Bag" },
  { word: "hat", name: "Hat" },
  { word: "tee", name: "Tee" },
  { word: "top", name: "Top" },
  { word: "uhr", name: "Uhr" },
  { word: "hut", name: "Hut" },
];

type BrandPattern = { name: string; brand: string; retailerId?: string };

const BRAND_PATTERNS: BrandPattern[] = [];
const HANDLE_ALIASES = new Map<string, { brand: string; retailerId?: string }>();

function pushBrand(name: string, brand: string, retailerId?: string) {
  const key = name.trim().toLowerCase();
  if (!key || BRAND_PATTERNS.some((row) => row.name.toLowerCase() === key)) return;
  BRAND_PATTERNS.push({ name: name.trim(), brand, retailerId });
}

function pushHandle(key: string, brand: string, retailerId?: string) {
  const collapsed = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!collapsed || HANDLE_ALIASES.has(collapsed)) return;
  HANDLE_ALIASES.set(collapsed, { brand, retailerId });
}

for (const retailer of RETAILERS) {
  pushBrand(retailer.name, retailer.name, retailer.id);
  pushHandle(retailer.id, retailer.name, retailer.id);
  pushHandle(retailer.name, retailer.name, retailer.id);
}

pushBrand("H&M", "H&M", "hm");
pushBrand("HM", "H&M", "hm");
pushBrand("& Other Stories", "& Other Stories", "stories");
pushBrand("Other Stories", "& Other Stories", "stories");
pushBrand("Levi's", "Levi's");
pushBrand("Levis", "Levi's");
pushBrand("A.P.C.", "A.P.C.");
pushBrand("APC", "A.P.C.");
pushBrand("cosstores", "COS", "cos");
pushBrand("Sezane", "Sézane", "sezane");
pushHandle("cosstores", "COS", "cos");
pushHandle("hm", "H&M", "hm");
pushHandle("handm", "H&M", "hm");
pushHandle("levis", "Levi's");
pushHandle("apc", "A.P.C.");
pushHandle("otherstories", "& Other Stories", "stories");
pushHandle("andotherstories", "& Other Stories", "stories");

BRAND_PATTERNS.sort((a, b) => b.name.length - a.name.length);

const PIECE_ALT = [...PIECES].sort((a, b) => b.word.length - a.word.length).map((piece) => escapeReg(piece.word)).join("|");
const LABEL_RE = new RegExp(`^(?:${PIECE_ALT})\\s*[:\\-\\u2013\\u2014]\\s*(.+)$`, "iu");
const PRICE_RE = /(?:[$€£₹]\s?\d[\d.,]*|\d[\d.,]*\s?(?:€|\$|£|₹|eur|usd|gbp|inr|rs\.?))\b/gi;
const PERCENT_RE = /\b\d+\s?%\s?off\b/gi;
const CODE_RE = /\b(?:use\s+)?code\s+[A-Za-z0-9_-]+\b/gi;
const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;
const HASHTAG_RE = /#[\p{L}\p{N}_]+/gu;
const MENTION_RE = /@([A-Za-z0-9._]{2,40})/g;

function escapeReg(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripPrices(value: string): string {
  return value.replace(PRICE_RE, " ").replace(PERCENT_RE, " ").replace(CODE_RE, " ").replace(/[ \t]{2,}/g, " ");
}

function normalizeInput(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\r\n?/g, "\n")
    .slice(0, MAX_INPUT);
}

function isInstagramUrl(raw: string): boolean {
  try {
    const host = new URL(raw).hostname.toLowerCase().replace(/^www\./, "");
    return host === "instagram.com" || host.endsWith(".instagram.com") || host === "instagr.am" || host.endsWith(".instagr.am");
  } catch {
    return /instagram\.com|instagr\.am/i.test(raw);
  }
}

function cleanUrl(raw: string): string {
  return raw.replace(/[.,!?;:]+$/g, "");
}

function collectLinks(text: string): string[] {
  const links: string[] = [];
  for (const match of text.matchAll(URL_RE)) {
    const url = cleanUrl(match[0]);
    if (!url || isInstagramUrl(url) || links.includes(url)) continue;
    links.push(url);
    if (links.length >= MAX_LINKS) break;
  }
  return links;
}

function linksOnLine(line: string): string[] {
  const links: string[] = [];
  for (const match of line.matchAll(URL_RE)) {
    const url = cleanUrl(match[0]);
    if (!url || isInstagramUrl(url) || links.includes(url)) continue;
    links.push(url);
  }
  return links;
}

function stripEdges(value: string): string {
  return value
    .replace(/^[\s\p{Extended_Pictographic}\p{So}\p{Sk}\p{P}\uFE0F\u200D]+/gu, "")
    .replace(/[\s\p{Extended_Pictographic}\p{So}\p{Sk}\p{P}\uFE0F\u200D]+$/gu, "")
    .trim();
}

function sentenceCase(value: string): string {
  const letters = value.replace(/[^\p{L}]/gu, "");
  const shouting = letters.length > 3 && letters === letters.toUpperCase();
  const base = shouting ? value.toLowerCase() : value;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function titleCaseWords(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (/[a-zà-ÿ]/.test(word) && /[A-ZÀ-Ý]/.test(word)) return word;
      if (word.length <= 3 && word === word.toUpperCase() && /[A-Z]/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

function overlap(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 < b1 && b0 < a1;
}

type Span = { index: number; length: number };

function overlapsAny(index: number, length: number, spans: Span[]): boolean {
  return spans.some((span) => overlap(index, index + length, span.index, span.index + span.length));
}

type BrandHit = { index: number; length: number; brand: string; retailerId?: string };

function findBrands(text: string): BrandHit[] {
  const hits: BrandHit[] = [];
  for (const pattern of BRAND_PATTERNS) {
    const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])(${escapeReg(pattern.name)})(?![\\p{L}\\p{N}])`, "giu");
    for (const match of text.matchAll(re)) {
      const token = match[1] ?? "";
      const index = (match.index ?? 0) + match[0].length - token.length;
      hits.push({ index, length: token.length, brand: pattern.brand, retailerId: pattern.retailerId });
    }
  }
  hits.sort((a, b) => b.length - a.length || a.index - b.index);
  const kept: BrandHit[] = [];
  for (const hit of hits) {
    if (kept.some((row) => overlap(row.index, row.index + row.length, hit.index, hit.index + hit.length))) continue;
    kept.push(hit);
  }
  kept.sort((a, b) => a.index - b.index);
  return kept;
}

function findPieces(text: string): Array<{ index: number; length: number; name: string }> {
  const hits: Array<{ index: number; length: number; name: string }> = [];
  for (const piece of PIECES) {
    const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])(${escapeReg(piece.word)})(?![\\p{L}\\p{N}])`, "giu");
    for (const match of text.matchAll(re)) {
      const token = match[1] ?? "";
      const index = (match.index ?? 0) + match[0].length - token.length;
      hits.push({ index, length: token.length, name: piece.name });
    }
  }
  hits.sort((a, b) => b.length - a.length || a.index - b.index);
  const kept: typeof hits = [];
  for (const hit of hits) {
    if (kept.some((row) => overlap(row.index, row.index + row.length, hit.index, hit.index + hit.length))) continue;
    kept.push(hit);
  }
  kept.sort((a, b) => a.index - b.index);
  return kept;
}

function pieceName(word: string): string {
  const found = PIECES.find((piece) => piece.word.toLowerCase() === word.toLowerCase());
  return found?.name ?? titleCaseWords(word);
}

function brandFromHandle(raw: string): { brand: string; retailerId?: string } {
  const bare = raw.replace(/^@/, "");
  const collapsed = bare.toLowerCase().replace(/[^a-z0-9]/g, "");
  const alias = HANDLE_ALIASES.get(collapsed);
  if (alias) return alias;
  const spaced = bare.replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();
  const known = findBrands(spaced).find((hit) => hit.index === 0 && hit.length === spaced.length);
  if (known) return { brand: known.brand, retailerId: known.retailerId };
  return { brand: titleCaseWords(spaced) };
}

function sameHandle(handle: string, creator: string | undefined): boolean {
  if (!creator) return false;
  return handle.toLowerCase().replace(/[^a-z0-9]/g, "") === creator.toLowerCase().replace(/^@/, "").replace(/[^a-z0-9]/g, "");
}

function tidyBrand(value: string): string {
  const cleaned = stripEdges(stripPrices(value).replace(/^@/, "").replace(/\s+/g, " ").trim());
  if (!cleaned || !/\p{L}/u.test(cleaned)) return "";
  return titleCaseWords(cleaned);
}

function stripNoise(value: string): string {
  return value
    .replace(HASHTAG_RE, " ")
    .replace(/\blink in bio\b/gi, " ")
    .replace(/\bshop the look\b/gi, " ")
    .replace(/\bpaid partnership\b/gi, " ")
    .replace(/\bfollow\s+@[A-Za-z0-9._]+/gi, " ")
    .replace(/\bsave this\b/gi, " ")
    .replace(/\bcomment\b[^\n]{0,80}?\bfor (?:the )?link\b/gi, " ")
    .replace(CODE_RE, " ")
    .replace(/\b(?:ad|gifted)\b/gi, " ");
}

function titleFromLine(raw: string): string {
  let line = raw.replace(HASHTAG_RE, " ").replace(URL_RE, " ");
  line = line.replace(MENTION_RE, " ");
  line = stripNoise(stripPrices(line)).replace(/\s+/g, " ").trim();
  line = stripEdges(line);
  if (!line || !/\p{L}/u.test(line)) return "";
  const end = line.search(/[.!?](?:\s|$)/);
  if (end >= 0) line = line.slice(0, end);
  line = stripEdges(line.replace(/[.!?]+$/g, "").trim());
  if (!line || !/\p{L}/u.test(line)) return "";
  if (line.length > MAX_TITLE) {
    const slice = line.slice(0, MAX_TITLE);
    const space = slice.lastIndexOf(" ");
    line = (space >= 40 ? slice.slice(0, space) : slice).trim();
  }
  return sentenceCase(line);
}

function compact(suggestion: CaptionSuggestion): CaptionSuggestion {
  const next: CaptionSuggestion = {
    name: stripPrices(suggestion.name).replace(/\s+/g, " ").trim(),
    brand: stripPrices(suggestion.brand).replace(/\s+/g, " ").trim(),
    source: suggestion.source,
  };
  if (suggestion.handle) next.handle = suggestion.handle;
  if (suggestion.retailerId) next.retailerId = suggestion.retailerId;
  if (suggestion.url && !isInstagramUrl(suggestion.url)) next.url = suggestion.url;
  return next;
}

function labelledSuggestion(line: string, url?: string): CaptionSuggestion | null {
  const match = stripEdges(line.replace(URL_RE, " ").replace(/\s+/g, " ").trim()).match(LABEL_RE);
  if (!match) return null;
  const label = match[0].split(/\s*[:\-\u2013\u2014]\s*/)[0] ?? "";
  const value = (match[1] ?? "").trim();
  const name = pieceName(label);
  const mention = value.match(/@([A-Za-z0-9._]{2,40})/);
  if (mention?.[1]) {
    const fromHandle = brandFromHandle(mention[1]);
    return compact({
      name,
      brand: fromHandle.brand,
      retailerId: fromHandle.retailerId,
      handle: `@${mention[1]}`,
      url,
      source: "label",
    });
  }
  const known = findBrands(value)[0];
  if (known) {
    return compact({ name, brand: known.brand, retailerId: known.retailerId, url, source: "label" });
  }
  const by = value.match(/\b(?:by|from|von)\s+(.+)$/i);
  const brandSource = by?.[1] ?? value;
  const brand = tidyBrand(brandSource);
  if (!brand) return compact({ name, brand: "", url, source: "label" });
  if (brand.split(/\s+/).length <= 4) return compact({ name, brand, url, source: "label" });
  return compact({ name: tidyBrand(brand) || name, brand: "", url, source: "label" });
}

function freeSuggestions(line: string, creator: string | undefined, url?: string): CaptionSuggestion[] {
  const text = line.replace(URL_RE, " ");
  const consumed: Span[] = [];
  const actors: Array<{ index: number; brand: string; retailerId?: string; handle?: string; source: "mention" | "brand" }> = [];
  for (const match of text.matchAll(MENTION_RE)) {
    const handle = match[1] ?? "";
    const index = match.index ?? 0;
    consumed.push({ index, length: match[0].length });
    if (!handle || sameHandle(handle, creator)) continue;
    const fromHandle = brandFromHandle(handle);
    actors.push({
      index,
      brand: fromHandle.brand,
      retailerId: fromHandle.retailerId,
      handle: `@${handle}`,
      source: "mention",
    });
  }
  for (const hit of findBrands(text)) {
    if (overlapsAny(hit.index, hit.length, consumed)) continue;
    actors.push({ index: hit.index, brand: hit.brand, retailerId: hit.retailerId, source: "brand" });
    consumed.push({ index: hit.index, length: hit.length });
  }
  for (const match of text.matchAll(/\b(?:by|from|von)\s+([^\n,.]{1,40})/gi)) {
    const phrase = match[1] ?? "";
    const local = match[0].toLowerCase().indexOf(phrase.toLowerCase());
    const index = (match.index ?? 0) + Math.max(0, local);
    if (overlapsAny(index, phrase.length, consumed)) continue;
    const known = findBrands(phrase)[0];
    const brand = known ? known.brand : tidyBrand(phrase);
    if (!brand) continue;
    actors.push({ index, brand, retailerId: known?.retailerId, source: "brand" });
    consumed.push({ index, length: phrase.length });
  }
  const pieces = findPieces(text).filter((piece) => !overlapsAny(piece.index, piece.length, consumed));
  actors.sort((a, b) => a.index - b.index);
  if (!actors.length) {
    return pieces.map((piece) => compact({ name: piece.name, brand: "", url, source: "label" }));
  }
  const used = new Set<number>();
  const out: CaptionSuggestion[] = [];
  for (const actor of actors) {
    let best = -1;
    let bestDist = Number.POSITIVE_INFINITY;
    pieces.forEach((piece, index) => {
      if (used.has(index)) return;
      const dist = Math.abs(piece.index - actor.index);
      if (dist < bestDist) {
        bestDist = dist;
        best = index;
      }
    });
    const piece = best >= 0 ? pieces[best] : undefined;
    if (best >= 0) used.add(best);
    out.push(compact({
      name: piece?.name ?? "",
      brand: actor.brand,
      retailerId: actor.retailerId,
      handle: actor.handle,
      url,
      source: actor.source,
    }));
  }
  pieces.forEach((piece, index) => {
    if (used.has(index)) return;
    out.push(compact({ name: piece.name, brand: "", url, source: "label" }));
  });
  return out;
}

function cleanCaption(text: string): string {
  const lines = text.split("\n").map((line) => {
    let next = line.replace(URL_RE, (url) => (isInstagramUrl(cleanUrl(url)) ? " " : url));
    next = stripNoise(next);
    next = stripPrices(next);
    return next.replace(/[ \t]{2,}/g, " ").trim();
  });
  const kept: string[] = [];
  for (const line of lines) {
    if (!line) {
      if (kept.length && kept[kept.length - 1] !== "") kept.push("");
      continue;
    }
    kept.push(line);
  }
  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_INPUT);
}

export function parseInstagramCaption(
  text: string,
  opts?: { creatorHandle?: string },
): CaptionParseResult {
  const source = typeof text === "string" ? normalizeInput(text) : "";
  if (!source.trim()) return { title: "", cleanedCaption: "", suggestions: [], links: [] };
  const links = collectLinks(source);
  let title = "";
  const pending: CaptionSuggestion[] = [];
  for (const rawLine of source.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    if (!title) {
      const nextTitle = titleFromLine(line);
      if (nextTitle) title = nextTitle;
    }
    const lineLinks = linksOnLine(line);
    const url = lineLinks.find((item) => links.includes(item));
    const labelled = labelledSuggestion(line, url);
    if (labelled && (labelled.name || labelled.brand)) pending.push(labelled);
    else pending.push(...freeSuggestions(line, opts?.creatorHandle, url));
  }
  const suggestions: CaptionSuggestion[] = [];
  const seen = new Map<string, CaptionSuggestion>();
  for (const item of pending) {
    if (!item.name && !item.brand) continue;
    const key = `${item.brand.toLowerCase()}|${item.name.toLowerCase()}`;
    const existing = seen.get(key);
    if (existing) {
      if (!existing.url && item.url) existing.url = item.url;
      if (!existing.handle && item.handle) existing.handle = item.handle;
      if (!existing.retailerId && item.retailerId) existing.retailerId = item.retailerId;
      continue;
    }
    if (suggestions.length >= MAX_SUGGESTIONS) break;
    seen.set(key, item);
    suggestions.push(item);
  }
  return { title, cleanedCaption: cleanCaption(source), suggestions, links };
}
