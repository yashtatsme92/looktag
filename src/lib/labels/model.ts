import { PublicError } from "../errors/public-error.ts";
import { COPY } from "../errors/copy.ts";
import { isEditorialLook, type Look } from "../looks/types.ts";

/** Portal-curated houses wear this mark on their profile. */
export const SCOUTED_FLAG = "Scouted";

export const LABEL_ID_PREFIX = "label-";

const SCORE_PER_LOOK = 12;
const SCORE_PER_PIN = 3;
const SCORE_PER_COMPARED = 5;

export type HouseStatus = "pending" | "approved" | "rejected" | "disabled" | "hold";

export type FashionLabel = {
  id: string;
  name: string;
  handle: string;
  bio: string;
  city: string;
  moods: string[];
  scouted: boolean;
  status: HouseStatus;
  ownerUserId?: string;
  createdAt: number;
  website?: string;
  coverSrc?: string;
  /** Present on the owner's House record and Admin queue. Empty unless declined. */
  declineReason?: string;
  lineCount?: number;
  followerCount?: number;
};

export const HOUSE_DECLINE_REASON_MAX = 500;

export type FashionCollection = {
  id: string;
  labelId: string;
  name: string;
  slug: string;
  caption: string;
  season: string;
  moods: string[];
  sortOrder: number;
  createdAt: number;
};

export type HouseCollectionGroup = {
  collection: FashionCollection;
  looks: Look[];
};

export type RankedLabel = {
  label: FashionLabel;
  looks: number;
  pins: number;
  compared: number;
  collectionCount: number;
  score: number;
};

export type SuggestedLook = {
  look: Look;
  source: "influencer" | "house";
  score: number;
};

/** Admin must give a reason the applicant can act on. */
export function houseDeclineReason(raw: unknown): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) throw new PublicError("Give a reason for declining.");
  return value.slice(0, HOUSE_DECLINE_REASON_MAX);
}

export function parseHouseStatus(value: unknown): HouseStatus {
  if (
    value === "pending" ||
    value === "rejected" ||
    value === "disabled" ||
    value === "approved" ||
    value === "hold"
  ) {
    return value;
  }
  return "approved";
}

export function isPublicHouse(label: Pick<FashionLabel, "status">): boolean {
  return label.status === "approved";
}

/** Consumer index. Scouted first, then the rest, by name. Mood and rank stay off this surface. */
export function consumerHouseIndex(labels: FashionLabel[]): { scouted: FashionLabel[]; more: FashionLabel[] } {
  const live = labels.filter(isPublicHouse);
  const byName = (a: FashionLabel, b: FashionLabel) => a.name.localeCompare(b.name);
  return {
    scouted: live.filter((label) => label.scouted).sort(byName),
    more: live.filter((label) => !label.scouted).sort(byName),
  };
}

/** Looks on a house profile. Collections are not public chrome. */
export function houseProfileLooks(
  looks: Look[],
  label: Pick<FashionLabel, "id" | "ownerUserId">,
): Look[] {
  return looks.filter((look) => Boolean(look.imageSrc) && looksBelongToHouse(look, label));
}

export function toggleHouseFollow(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

export type FashionStyle = {
  id: string;
  labelId: string;
  collectionId: string;
  collectionSlug?: string;
  name: string;
  description: string;
  imageSrc: string;
  images?: string[];
  sortOrder: number;
};

/** Shopper lines are collections that actually contain Styles. Empty lines stay hidden. */
export function publicLines(
  collections: FashionCollection[],
  styles: FashionStyle[],
): Array<{ collection: FashionCollection; styles: FashionStyle[] }> {
  const ordered = [...collections].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
  );
  return ordered
    .map((collection) => ({
      collection,
      styles: styles
        .filter((style) => style.collectionId === collection.id)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    }))
    .filter((row) => row.styles.length > 0);
}

/** House covers come from House manage, else the first Style. Never a look. */
export function houseCoverSrc(lines: Array<{ styles: FashionStyle[] }>, explicit?: string): string {
  const cover = explicit?.trim();
  if (cover) return cover;
  return lines[0]?.styles[0]?.imageSrc ?? "";
}

const MAX_STYLE_PHOTO = 1_500_000;
const MAX_STYLE_PHOTOS = 6;

export function isStylePhoto(src: string): boolean {
  if (!src) return false;
  return (
    src.startsWith("/") ||
    src.startsWith("https://") ||
    src.startsWith("http://") ||
    src.startsWith("data:image/")
  );
}

/** A Style is a name plus at least one photo. No price field. */
export function styleDraft(input: {
  name: string;
  description?: string;
  imageSrc: string;
  images?: string[];
}): { name: string; description: string; imageSrc: string; images: string[] } {
  const name = input.name.trim();
  if (name.length < 2) throw new PublicError("Give the style a name.");
  const photos = [...new Set([input.imageSrc, ...(input.images ?? [])].map((item) => item.trim()).filter(isStylePhoto))];
  if (photos.length === 0) throw new PublicError("Add a photo.");
  if (photos.length > MAX_STYLE_PHOTOS) photos.length = MAX_STYLE_PHOTOS;
  if (photos.some((src) => src.length > MAX_STYLE_PHOTO)) throw new PublicError(COPY.photoTooLargeFormat);
  return {
    name: name.slice(0, 80),
    description: (input.description ?? "").trim().slice(0, 600),
    imageSrc: photos[0] ?? "",
    images: photos,
  };
}

export function houseCoverDraft(src: string): string {
  const value = src.trim();
  if (!value) return "";
  if (!isStylePhoto(value) || value.length > MAX_STYLE_PHOTO) throw new PublicError(COPY.photoTooLargeFormat);
  return value;
}

export function normalizeHouseWebsite(raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  const withProto = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  let url: URL;
  try {
    url = new URL(withProto);
  } catch {
    throw new PublicError("Enter a website, or leave it blank.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new PublicError("Enter a website, or leave it blank.");
  }
  return url.toString();
}

/** One feed Style card, Scouted live Houses only. */
export function pickFeedStyle(
  styles: FashionStyle[],
  labels: Array<Pick<FashionLabel, "id" | "name" | "scouted" | "status">>,
): { style: FashionStyle; houseName: string } | null {
  const live = new Map(
    labels.filter((label) => label.scouted && isPublicHouse(label)).map((label) => [label.id, label.name]),
  );
  const style = [...styles]
    .filter((item) => live.has(item.labelId))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))[0];
  if (!style) return null;
  const houseName = live.get(style.labelId);
  return houseName ? { style, houseName } : null;
}

/**
 * Where to insert the single Style card in a run of looks.
 * Never the lead (index 0). Null when the run is too short to keep it inside 1-in-8.
 */
export function styleCardSlot(lookCount: number): number | null {
  if (lookCount < 4) return null;
  return 4;
}

export function housesSwitchCopy(turningOff: boolean): { title: string; body: string; confirm: string } {
  if (turningOff) {
    return {
      title: "Turn off Houses?",
      body: "Shoppers won't see Houses, Lines, Styles or Follow. House accounts are paused. Nothing is deleted.",
      confirm: "Turn off Houses",
    };
  }
  return {
    title: "Turn Houses back on?",
    body: "Shoppers will see Houses again. Each House comes back as it was.",
    confirm: "Turn on Houses",
  };
}

export function moveLineOrder<T extends { id: string }>(
  rows: readonly T[],
  id: string,
  direction: "up" | "down",
): T[] | null {
  const index = rows.findIndex((row) => row.id === id);
  const next = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || next < 0 || next >= rows.length) return null;
  const copy = rows.slice();
  const [row] = copy.splice(index, 1);
  copy.splice(next, 0, row!);
  return copy;
}

export type HouseQueueAction = {
  id: "approve" | "decline" | "hold" | "disable" | "enable" | "scouted";
  label: string;
  /** Null when the control is Scouted, not a status change. */
  status: HouseStatus | null;
};

/** Waiting, live, hold, declined, and disabled are different queues. Decline is not Disable. */
export function houseQueueActions(status: HouseStatus): HouseQueueAction[] {
  if (status === "pending") {
    return [
      { id: "approve", label: "Approve", status: "approved" },
      { id: "decline", label: "Decline", status: "rejected" },
      { id: "hold", label: "Hold", status: "hold" },
    ];
  }
  if (status === "approved") {
    return [
      { id: "scouted", label: "Scouted", status: null },
      { id: "disable", label: "Disable", status: "disabled" },
    ];
  }
  if (status === "disabled") return [{ id: "enable", label: "Enable", status: "approved" }];
  return [
    { id: "approve", label: "Approve", status: "approved" },
    { id: "decline", label: "Decline", status: "rejected" },
  ];
}

export function queueStatusLabel(status: HouseStatus): string {
  if (status === "approved") return "Live";
  if (status === "pending") return "Waiting";
  if (status === "disabled") return "Disabled";
  if (status === "hold") return "Hold";
  return "Declined";
}

/** Line row subtitle: "FW25 · 8 Styles". A blank tag is just the count. */
export function lineStyleMeta(tag: string, count: number): string {
  const styles = `${count} ${count === 1 ? "Style" : "Styles"}`;
  const trimmed = tag.trim();
  return trimmed ? `${trimmed} · ${styles}` : styles;
}

export type HouseSessionMode = "gate" | "apply" | "manage";

/** Guest stays on the gate. A signed-in house manages; everyone else applies. */
export function houseSessionMode(input: { signedIn: boolean; hasHouse: boolean }): HouseSessionMode {
  if (!input.signedIn) return "gate";
  return input.hasHouse ? "manage" : "apply";
}

/** Anonymous collection lists only include houses that are already approved. */
export function collectionsForPublicHouses(
  collections: FashionCollection[],
  labels: Pick<FashionLabel, "id" | "status">[],
): FashionCollection[] {
  const approved = new Set(labels.filter(isPublicHouse).map((label) => label.id));
  return collections.filter((collection) => approved.has(collection.labelId));
}

export function isLabelUserId(userId: string): boolean {
  return userId.startsWith(LABEL_ID_PREFIX);
}

export function collectionSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function nextCollectionSlug(name: string, taken: string[]): string {
  const base = collectionSlug(name) || "collection";
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

export function collectionPath(labelId: string, collection: Pick<FashionCollection, "slug">): string {
  return `/houses/${labelId}/${collection.slug}`;
}

export function likingsFromLooks(looks: Look[]): string[] {
  const counts = new Map<string, number>();
  for (const look of looks) {
    for (const mood of look.moods ?? []) {
      if (!mood) continue;
      counts.set(mood, (counts.get(mood) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id]) => id);
}

export function moodOverlap(moods: string[] | undefined, likings: string[]): number {
  if (!moods?.length || likings.length === 0) return 0;
  const wanted = new Set(likings);
  return moods.filter((mood) => wanted.has(mood)).length;
}

export function labelMatchScore(label: FashionLabel, likings: string[]): number {
  const overlap = moodOverlap(label.moods, likings);
  const scoutedBoost = label.scouted ? 0.5 : 0;
  if (likings.length === 0) return scoutedBoost;
  return overlap + scoutedBoost;
}

export function labelsForLikings(labels: FashionLabel[], likings: string[]): FashionLabel[] {
  return [...labels].sort((a, b) => {
    const score = labelMatchScore(b, likings) - labelMatchScore(a, likings);
    if (score !== 0) return score;
    if (a.scouted !== b.scouted) return a.scouted ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function comparedPins(look: Look): number {
  return look.tags.filter((tag) => (tag.offers?.length ?? 0) >= 2).length;
}

function houseScore(
  looks: number,
  pins: number,
  compared: number,
  weights = { look: SCORE_PER_LOOK, pin: SCORE_PER_PIN, compared: SCORE_PER_COMPARED },
): number {
  return looks * weights.look + pins * weights.pin + compared * weights.compared;
}

export function looksBelongToHouse(
  look: Pick<Look, "userId">,
  label: Pick<FashionLabel, "id" | "ownerUserId">,
): boolean {
  return look.userId === label.id || Boolean(label.ownerUserId && look.userId === label.ownerUserId);
}

export function collectionIdsForLabel(
  looks: Look[],
  label: Pick<FashionLabel, "id" | "ownerUserId">,
): string[] {
  const ids = new Set<string>();
  for (const look of looks) {
    if (!looksBelongToHouse(look, label) || !look.collectionId) continue;
    ids.add(look.collectionId);
  }
  return [...ids];
}

export function groupLooksByCollection(
  collections: FashionCollection[],
  looks: Look[],
): HouseCollectionGroup[] {
  const ordered = [...collections].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
  );
  const buckets = new Map<string, Look[]>(ordered.map((item) => [item.id, []]));
  const ungrouped: Look[] = [];
  for (const look of looks) {
    const bucket = look.collectionId ? buckets.get(look.collectionId) : undefined;
    if (bucket) bucket.push(look);
    else ungrouped.push(look);
  }
  const grouped = ordered
    .map((collection) => ({
      collection,
      looks: buckets.get(collection.id) ?? [],
    }))
    .filter((row) => row.looks.length > 0);
  if (ungrouped.length === 0) return grouped;
  const labelId = collections[0]?.labelId ?? ungrouped[0]?.userId ?? "";
  grouped.push({
    collection: {
      id: `${labelId}-ungrouped`,
      labelId,
      name: "Looks",
      slug: "looks",
      caption: "",
      season: "",
      moods: [],
      sortOrder: 999,
      createdAt: 0,
    },
    looks: ungrouped,
  });
  return grouped;
}

export function rankLabels(
  labels: FashionLabel[],
  looks: Look[],
  weights?: { look: number; pin: number; compared: number },
): RankedLabel[] {
  return labels
    .map((label) => {
      const owned = looks.filter((look) => looksBelongToHouse(look, label));
      const pins = owned.reduce((sum, look) => sum + look.tags.length, 0);
      const compared = owned.reduce((sum, look) => sum + comparedPins(look), 0);
      return {
        label,
        looks: owned.length,
        pins,
        compared,
        collectionCount: collectionIdsForLabel(owned, label).length,
        score: houseScore(owned.length, pins, compared, weights),
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.looks !== a.looks) return b.looks - a.looks;
      if (a.label.scouted !== b.label.scouted) return a.label.scouted ? -1 : 1;
      return a.label.name.localeCompare(b.label.name);
    });
}

export function suggestLooks(input: {
  looks: Look[];
  labels: FashionLabel[];
  likings: string[];
  limit?: number;
}): SuggestedLook[] {
  const limit = input.limit ?? 6;
  const labelIds = new Set(input.labels.map((label) => label.id));
  const scouted = new Set(input.labels.filter((label) => label.scouted).map((label) => label.id));

  function score(look: Look, source: SuggestedLook["source"]): number {
    const overlap = moodOverlap(look.moods, input.likings);
    const houseBoost = source === "house" ? 1 : 0;
    const scoutedBoost = scouted.has(look.userId) ? 2 : 0;
    const recency = Math.max(0, look.createdAt) / 1_000_000_000_000;
    return overlap * 10 + houseBoost + scoutedBoost + recency;
  }

  const influencers: SuggestedLook[] = input.looks
    .filter((look) => look.userId && !isEditorialLook(look) && !labelIds.has(look.userId))
    .map((look) => ({ look, source: "influencer" as const, score: score(look, "influencer") }));

  const houses: SuggestedLook[] = input.looks
    .filter((look) => labelIds.has(look.userId))
    .map((look) => ({ look, source: "house" as const, score: score(look, "house") }));

  const pick = (rows: SuggestedLook[], count: number) =>
    [...rows].sort((a, b) => b.score - a.score || a.look.title.localeCompare(b.look.title)).slice(0, count);

  const half = Math.max(1, Math.ceil(limit / 2));
  const mixed: SuggestedLook[] = [];
  const fromInfluencers = pick(influencers, half);
  const fromHouses = pick(houses, half);
  const max = Math.max(fromInfluencers.length, fromHouses.length);
  for (let i = 0; i < max && mixed.length < limit; i += 1) {
    const house = fromHouses[i];
    const influencer = fromInfluencers[i];
    if (house) mixed.push(house);
    if (influencer && mixed.length < limit) mixed.push(influencer);
  }
  if (mixed.length < limit) {
    const used = new Set(mixed.map((row) => row.look.id));
    for (const row of pick([...influencers, ...houses], limit * 2)) {
      if (used.has(row.look.id)) continue;
      mixed.push(row);
      used.add(row.look.id);
      if (mixed.length >= limit) break;
    }
  }
  return mixed.slice(0, limit);
}

export function looksForYou(looks: Look[], labels: FashionLabel[], likings: string[]): Look[] {
  const suggested = suggestLooks({ looks, labels, likings, limit: looks.length });
  if (suggested.length > 0) return suggested.map((row) => row.look);
  if (likings.length === 0) {
    return looks.filter((look) => !isEditorialLook(look));
  }
  return [...looks].sort(
    (a, b) => moodOverlap(b.moods, likings) - moodOverlap(a.moods, likings),
  );
}
