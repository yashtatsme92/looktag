import type { Look, ProductTag } from "../looks/types.ts";
import type { EchoLookCard, EchoMatch, EchoSignal } from "./types.ts";

export type { EchoLookCard, EchoMatch, EchoSignal };

export type EchoCategory =
  | "knitwear"
  | "outerwear"
  | "tailoring"
  | "shirt"
  | "trousers"
  | "denim"
  | "dress"
  | "skirt"
  | "shoes"
  | "bag"
  | "accessory"
  | "other";

export type EchoFeatures = {
  id: string;
  userId: string;
  createdAt: number;
  pieceKeys: Set<string>;
  brandCats: Set<string>;
  brands: Set<string>;
  houseIds: Set<string>;
  moods: Set<string>;
  houseNames: Map<string, string>;
  embedding?: number[];
};

export type Scorer = (src: EchoFeatures, cand: EchoFeatures) => EchoSignal | null;

/** Documented echo-v1 weights. Each signal is capped so one kind cannot run away. */
export const ECHO_WEIGHTS = {
  pieceEach: 40,
  pieceMax: 80,
  brandCatEach: 15,
  brandCatMax: 30,
  brandOnlyEach: 5,
  brandOnlyMax: 10,
  house: 20,
  mood: 20,
  creator: 4,
  visual: 25,
} as const;

export const ECHO_SCORE_THRESHOLD = 12;
export const ECHO_DIVERSITY_TOP = 12;
export const ECHO_DIVERSITY_PER_CREATOR = 3;
export const ECHO_DEFAULT_LIMIT = 24;
/** TODO: add a SQL prefilter (brand/URL/label/mood overlap) when the catalog grows past ~5k. */
export const ECHO_CANDIDATE_CAP = 5000;

const CATEGORY_KEYWORDS: Array<{ category: EchoCategory; words: string[] }> = [
  { category: "knitwear", words: ["knitwear", "knit", "sweater", "jumper", "cardigan", "pullover"] },
  { category: "outerwear", words: ["outerwear", "coat", "jacket", "parka", "trench", "puffer", "anorak"] },
  { category: "tailoring", words: ["tailoring", "tailored", "blazer", "suit", "waistcoat"] },
  { category: "denim", words: ["denim", "jean", "jeans"] },
  { category: "trousers", words: ["trousers", "trouser", "pants", "pant", "chino", "slack"] },
  { category: "dress", words: ["dress", "gown"] },
  { category: "skirt", words: ["skirt"] },
  { category: "shirt", words: ["shirt", "blouse", "tee", "t-shirt", "tshirt", "top"] },
  { category: "shoes", words: ["shoes", "shoe", "boot", "boots", "loafer", "sneaker", "heel", "sandal", "mule"] },
  { category: "bag", words: ["bag", "tote", "clutch", "purse", "handbag"] },
  { category: "accessory", words: ["accessory", "belt", "scarf", "hat", "jewel", "watch", "sunglass", "glove"] },
];

const CATEGORY_LABEL: Record<EchoCategory, string> = {
  knitwear: "Knitwear",
  outerwear: "Outerwear",
  tailoring: "Tailoring",
  shirt: "Shirt",
  trousers: "Trousers",
  denim: "Denim",
  dress: "Dress",
  skirt: "Skirt",
  shoes: "Shoes",
  bag: "Bag",
  accessory: "Accessory",
  other: "Other",
};

export function categoryOf(name: string): EchoCategory {
  const hay = name.toLowerCase();
  for (const row of CATEGORY_KEYWORDS) {
    if (row.words.some((word) => hay.includes(word))) return row.category;
  }
  return "other";
}

/** Lowercase host + path. Strip query, hash, utm and a trailing slash. */
export function normalizePieceUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    const host = url.host.toLowerCase();
    let path = url.pathname.replace(/\/+$/, "") || "";
    if (path === "/") path = "";
    return `${host}${path}`.toLowerCase();
  } catch {
    const stripped = value.split("#")[0]?.split("?")[0] ?? "";
    const cleaned = stripped.replace(/\/+$/, "").toLowerCase();
    return cleaned || null;
  }
}

function tagUrls(tag: ProductTag): string[] {
  const urls = [tag.url, tag.wornUrl, ...(tag.offers ?? []).map((offer) => offer.url)];
  return urls.filter((url): url is string => Boolean(url?.trim()));
}

export function extractEchoFeatures(
  look: Pick<Look, "id" | "userId" | "createdAt" | "tags" | "moods" | "collectionId">,
  extras: {
    collectionLabelId?: string | null;
    collectionHouseName?: string | null;
    styleLabels?: ReadonlyMap<string, { labelId: string; houseName?: string }>;
  } = {},
): EchoFeatures {
  const pieceKeys = new Set<string>();
  const brandCats = new Set<string>();
  const brands = new Set<string>();
  const houseIds = new Set<string>();
  const houseNames = new Map<string, string>();
  if (extras.collectionLabelId) {
    houseIds.add(extras.collectionLabelId);
    if (extras.collectionHouseName) houseNames.set(extras.collectionLabelId, extras.collectionHouseName);
  }
  for (const tag of look.tags ?? []) {
    for (const url of tagUrls(tag)) {
      const key = normalizePieceUrl(url);
      if (key) pieceKeys.add(key);
    }
    if (tag.styleId) {
      pieceKeys.add(`style:${tag.styleId}`);
      const style = extras.styleLabels?.get(tag.styleId);
      if (style?.labelId) {
        houseIds.add(style.labelId);
        if (style.houseName) houseNames.set(style.labelId, style.houseName);
      }
    }
    const brand = tag.brand.trim().toLowerCase();
    if (brand) {
      brands.add(brand);
      brandCats.add(`${brand}|${categoryOf(tag.name)}`);
    }
  }
  return {
    id: look.id,
    userId: look.userId,
    createdAt: look.createdAt,
    pieceKeys,
    brandCats,
    brands,
    houseIds,
    moods: new Set((look.moods ?? []).map((mood) => mood.trim().toLowerCase()).filter(Boolean)),
    houseNames,
  };
}

function intersectionSize(a: Set<string>, b: Set<string>): number {
  let n = 0;
  for (const item of a) if (b.has(item)) n += 1;
  return n;
}

function sharedValues(a: Set<string>, b: Set<string>): string[] {
  return [...a].filter((item) => b.has(item));
}

export function pieceScorer(src: EchoFeatures, cand: EchoFeatures): EchoSignal | null {
  const shared = intersectionSize(src.pieceKeys, cand.pieceKeys);
  if (shared <= 0) return null;
  return { kind: "piece", weight: Math.min(ECHO_WEIGHTS.pieceMax, shared * ECHO_WEIGHTS.pieceEach), label: "Same piece" };
}

export function brandCategoryScorer(src: EchoFeatures, cand: EchoFeatures): EchoSignal | null {
  const sharedCats = sharedValues(src.brandCats, cand.brandCats);
  if (sharedCats.length > 0) {
    const category = sharedCats[0]?.split("|")[1] ?? "other";
    const label = `Same brand · ${CATEGORY_LABEL[category as EchoCategory] ?? "Other"}`;
    return {
      kind: "brandCategory",
      weight: Math.min(ECHO_WEIGHTS.brandCatMax, sharedCats.length * ECHO_WEIGHTS.brandCatEach),
      label,
    };
  }
  const sharedBrands = intersectionSize(src.brands, cand.brands);
  if (sharedBrands <= 0) return null;
  return {
    kind: "brandCategory",
    weight: Math.min(ECHO_WEIGHTS.brandOnlyMax, sharedBrands * ECHO_WEIGHTS.brandOnlyEach),
    label: "Same brand",
  };
}

export function houseScorer(src: EchoFeatures, cand: EchoFeatures): EchoSignal | null {
  const shared = sharedValues(src.houseIds, cand.houseIds);
  if (shared.length === 0) return null;
  const name = src.houseNames.get(shared[0]!) || cand.houseNames.get(shared[0]!) || "House";
  return { kind: "house", weight: ECHO_WEIGHTS.house, label: `Same House · ${name}` };
}

export function moodScorer(src: EchoFeatures, cand: EchoFeatures): EchoSignal | null {
  if (src.moods.size === 0 || cand.moods.size === 0) return null;
  const shared = sharedValues(src.moods, cand.moods);
  if (shared.length === 0) return null;
  const union = new Set([...src.moods, ...cand.moods]).size;
  const jaccard = union === 0 ? 0 : shared.length / union;
  if (jaccard <= 0) return null;
  return { kind: "mood", weight: ECHO_WEIGHTS.mood * jaccard, label: `Same mood · ${shared[0]}` };
}

export function creatorScorer(src: EchoFeatures, cand: EchoFeatures): EchoSignal | null {
  if (!src.userId || src.userId !== cand.userId) return null;
  return { kind: "creator", weight: ECHO_WEIGHTS.creator, label: "Same creator" };
}

/** Future embeddings: cosine × 25. No-ops until looks carry a vector. */
export function visualScorer(src: EchoFeatures, cand: EchoFeatures): EchoSignal | null {
  const a = src.embedding;
  const b = cand.embedding;
  if (!a?.length || !b?.length || a.length !== b.length) return null;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  if (na <= 0 || nb <= 0) return null;
  const cosine = dot / (Math.sqrt(na) * Math.sqrt(nb));
  if (cosine <= 0) return null;
  return { kind: "visual", weight: cosine * ECHO_WEIGHTS.visual, label: "Similar look" };
}

export const SCORERS: Scorer[] = [pieceScorer, brandCategoryScorer, houseScorer, moodScorer, creatorScorer, visualScorer];

export function scoreEchoCandidate(
  src: EchoFeatures,
  cand: EchoFeatures,
  scorers: readonly Scorer[] = SCORERS,
): { score: number; signals: EchoSignal[] } {
  const signals = scorers
    .map((scorer) => scorer(src, cand))
    .filter((signal): signal is EchoSignal => Boolean(signal && signal.weight > 0))
    .sort((a, b) => b.weight - a.weight || a.kind.localeCompare(b.kind));
  const score = signals.reduce((sum, signal) => sum + signal.weight, 0);
  return { score, signals };
}

export function echoWhy(signals: readonly EchoSignal[]): string {
  const ranked = [...signals].sort((a, b) => {
    const aCreator = a.kind === "creator" ? 1 : 0;
    const bCreator = b.kind === "creator" ? 1 : 0;
    return aCreator - bCreator || b.weight - a.weight;
  });
  return ranked
    .slice(0, 2)
    .map((signal) => signal.label)
    .join(" · ");
}

export function qualifiesEchoMatch(score: number, signals: readonly EchoSignal[]): boolean {
  if (score < ECHO_SCORE_THRESHOLD) return false;
  return signals.some((signal) => signal.kind !== "creator");
}

export function compareEchoMatches(
  a: { score: number; look: Pick<EchoLookCard, "id" | "createdAt"> },
  b: { score: number; look: Pick<EchoLookCard, "id" | "createdAt"> },
): number {
  return b.score - a.score || b.look.createdAt - a.look.createdAt || a.look.id.localeCompare(b.look.id);
}

export function diversifyEchoMatches<T extends { look: Pick<EchoLookCard, "userId"> }>(matches: readonly T[]): T[] {
  const picked: T[] = [];
  const deferred: T[] = [];
  const counts = new Map<string, number>();
  for (const match of matches) {
    if (picked.length < ECHO_DIVERSITY_TOP) {
      const n = counts.get(match.look.userId) ?? 0;
      if (n >= ECHO_DIVERSITY_PER_CREATOR) {
        deferred.push(match);
        continue;
      }
      counts.set(match.look.userId, n + 1);
      picked.push(match);
    } else {
      picked.push(match);
    }
  }
  while (picked.length < ECHO_DIVERSITY_TOP && deferred.length > 0) picked.push(deferred.shift()!);
  return [...picked, ...deferred];
}

export function pageWhyThese(matches: readonly EchoMatch[], houseName?: string | null): string {
  if (matches.length === 0) return "Few looks like this yet";
  const counts = new Map<string, number>();
  for (const match of matches) {
    const lead = match.signals.find((signal) => signal.kind !== "creator") ?? match.signals[0];
    if (!lead) continue;
    counts.set(lead.kind, (counts.get(lead.kind) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([kind]) => kind);
  const bits: string[] = [];
  if (top.includes("piece")) bits.push("shared pieces");
  if (top.includes("brandCategory")) bits.push("brand");
  if (top.includes("house") || houseName) bits.push(houseName ? houseName : "House");
  if (top.includes("mood")) bits.push("mood");
  if (bits.length === 0) return "Matched on close looks";
  if (bits.length === 1) return `Matched on ${bits[0]}`;
  return `Matched on ${bits.slice(0, -1).join(", ")} and ${bits[bits.length - 1]}`;
}

export function toEchoCard(look: Look): EchoLookCard {
  const { tags: _tags, ...card } = look;
  return card;
}
