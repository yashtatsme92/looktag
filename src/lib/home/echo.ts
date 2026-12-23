import type { Look } from "../looks/types.ts";
import { freshFirst, savesTune, showLessOrder, type FreshWindow } from "./engagement.ts";

export const ECHO_FROM_KEY = "looktag-echo-from";

/** Phase 1 home. Mood is a similarity signal only — never a pill. Prices stay off the plate. */
export function pieceLine(look: Pick<Look, "tags">): string {
  const count = look.tags.length;
  if (count === 0) return "";
  return count === 1 ? "1 piece" : `${count} pieces`;
}

/** Creator only. Look-level House names are not kickers (locked 2026-10-02). */
export function echoKicker(look: Pick<Look, "creator">, _houseName?: string): string {
  return look.creator?.trim() ?? "";
}

/** Quiet beat whisper. Captions only — not a mood filter. */
export function beatLabel(look: Pick<Look, "caption">): string | null {
  const caption = look.caption?.trim() ?? "";
  if (!caption || caption.length > 42) return null;
  return caption;
}

function withImage(looks: Look[]): Look[] {
  return looks.filter((look) => Boolean(look.imageSrc));
}

/** The shopper's For you order: show-less, saves tune, then Fresh first (FF1). One definition for every surface. */
export function forYouOrder(
  looks: readonly Look[],
  input: { lessIds: readonly string[]; savedIds: readonly string[]; savesOn: boolean; freshOn: boolean; now: number; freshWindow: FreshWindow },
): Look[] {
  const muted = showLessOrder(looks, input.lessIds);
  const tunedSaves = input.savesOn ? savesTune(muted, input.savedIds) : muted;
  return input.freshOn ? freshFirst(tunedSaves, input.now, input.freshWindow) : tunedSaves;
}

/** Legacy Home hash: `#echo`, `#echo:<lookId>`, or `#echo:<lookId>:<chip>|<chip>`. */
export function parseLegacyEchoHash(hash: string): { lookId: string } | null {
  const raw = hash.replace(/^#/, "");
  if (raw !== "echo" && !raw.startsWith("echo:")) return null;
  const body = raw.slice("echo".length).replace(/^:/, "");
  if (!body) return { lookId: "" };
  const lookId = body.split(":")[0] ?? "";
  return { lookId };
}

/** Legacy look-detail search. `?echo=1` now redirects to `/echo/$lookId`. */
export function parseLookEchoSearch(search: { echo?: unknown; trail?: unknown }): { echo?: 1 } {
  const echo = search.echo === 1 || search.echo === "1" ? 1 : undefined;
  return echo ? { echo } : {};
}

/** Short run of one creator, starting at the look that opened it. */
export function creatorRun(anchor: Look, looks: Look[]): Look[] {
  if (!anchor.userId) return withImage([anchor]);
  const same = withImage(looks).filter((look) => look.userId === anchor.userId);
  const list = same.length > 0 ? same : withImage([anchor]);
  const index = list.findIndex((look) => look.id === anchor.id);
  if (index <= 0) return list;
  return [...list.slice(index), ...list.slice(0, index)];
}

export type EchoSwipe = "stay" | "next" | "prev" | "lane" | "end" | "back";

/** Which full-height plate owns this scroll position. */
export function echoSnapIndex(scrollTop: number, height: number, count: number): number {
  if (!Number.isFinite(scrollTop) || !Number.isFinite(height) || height <= 0 || count <= 0) return 0;
  const index = Math.round(scrollTop / height);
  return Math.min(count - 1, Math.max(0, index));
}

/** Vertical swipe moves the plate. A left peel opens Echo. Small drags stay put. */
export function echoSwipe(input: {
  dx: number;
  dy: number;
  index: number;
  length: number;
  mode: "feed" | "lane" | "creator" | "following";
  showingReturn?: boolean;
}): EchoSwipe {
  const { dx, dy, index, length, mode, showingReturn } = input;
  if (mode === "feed" && dx < -64 && Math.abs(dx) > Math.abs(dy)) return "lane";
  if (Math.abs(dy) < 48 || Math.abs(dy) < Math.abs(dx)) return "stay";
  if (dy < 0) {
    if (index < length - 1) return "next";
    if (mode === "creator" && index === length - 1) return "end";
    if (showingReturn) return "back";
    return "stay";
  }
  if (index > 0) return "prev";
  return "stay";
}
