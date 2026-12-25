/**
 * Instagram import handoff for the in-tab Create draft.
 * Suggestions only — never the raw pasted caption, a handle, or a price.
 */
import type { CaptionParseResult, CaptionSuggestion } from "./caption-parse.ts";

export const IG_IMPORT_KEY = "looktag-create-ig-v1";

export type IgChip = CaptionSuggestion & { id: string };

export type IgImportSession = {
  active: boolean;
  stage: "caption" | "pins";
  title: string;
  cleanedCaption: string;
  suggestions: IgChip[];
  links: string[];
  armedId: string | null;
  /** Lower-cased brand|name keys the creator dismissed or already placed. */
  dismissed: string[];
  draftTracked: boolean;
};

type StoreLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function emptyIgSession(): IgImportSession {
  return {
    active: true,
    stage: "caption",
    title: "",
    cleanedCaption: "",
    suggestions: [],
    links: [],
    armedId: null,
    dismissed: [],
    draftTracked: false,
  };
}

export function chipKey(chip: { brand: string; name: string }): string {
  return `${chip.brand.trim().toLowerCase()}|${chip.name.trim().toLowerCase()}`;
}

export function chipLabel(chip: { brand: string; name: string }): string {
  if (chip.brand && chip.name) return `${chip.brand} ${chip.name}`;
  return chip.brand || chip.name || "Piece";
}

export function sessionFromParse(prev: IgImportSession, result: CaptionParseResult): IgImportSession {
  const dismissed = new Set(prev.dismissed);
  const suggestions: IgChip[] = [];
  for (const item of result.suggestions) {
    const key = chipKey(item);
    if (dismissed.has(key)) continue;
    suggestions.push({ ...item, id: `ig-${key}` });
  }
  const armedId = suggestions.some((chip) => chip.id === prev.armedId) ? prev.armedId : null;
  return {
    ...prev,
    active: true,
    title: result.title,
    cleanedCaption: result.cleanedCaption,
    suggestions,
    links: result.links,
    armedId,
  };
}

export function linkChip(url: string, existing: IgChip[]): IgChip | null {
  if (existing.some((chip) => chip.url === url)) return null;
  let host = "Link";
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    host = "Link";
  }
  const chip: IgChip = { id: `ig-link|${host}|${url}`, name: "", brand: host, url, source: "link" };
  if (existing.some((item) => item.id === chip.id)) return null;
  return chip;
}

export function prefillEmpty<T extends { name: string; brand: string; url: string; retailerId: string }>(
  tag: T,
  chip: CaptionSuggestion,
): T {
  return {
    ...tag,
    name: tag.name.trim() ? tag.name : chip.name,
    brand: tag.brand.trim() ? tag.brand : chip.brand,
    url: tag.url.trim() ? tag.url : chip.url ?? "",
    retailerId: tag.retailerId.trim() ? tag.retailerId : chip.retailerId ?? "",
  };
}

function sessionStore(): StoreLike | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

function isSession(value: unknown): value is IgImportSession {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<IgImportSession>;
  return row.active === true && (row.stage === "caption" || row.stage === "pins") && Array.isArray(row.suggestions);
}

export function loadIgImport(store: StoreLike | null = sessionStore()): IgImportSession | null {
  if (!store) return null;
  try {
    const raw = store.getItem(IG_IMPORT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isSession(parsed)) return null;
    return {
      ...emptyIgSession(),
      ...parsed,
      suggestions: parsed.suggestions.filter((chip) => chip && typeof chip.id === "string").slice(0, 8),
      links: Array.isArray(parsed.links) ? parsed.links.filter((link) => typeof link === "string").slice(0, 8) : [],
      dismissed: Array.isArray(parsed.dismissed) ? parsed.dismissed.filter((key) => typeof key === "string").slice(0, 24) : [],
    };
  } catch {
    return null;
  }
}

export function saveIgImport(session: IgImportSession, store: StoreLike | null = sessionStore()): void {
  if (!store) return;
  try {
    const { ...safe } = session;
    store.setItem(IG_IMPORT_KEY, JSON.stringify(safe));
  } catch {
    // private mode or quota — the in-memory draft still works
  }
}

export function clearIgImport(store: StoreLike | null = sessionStore()): void {
  if (!store) return;
  try {
    store.removeItem(IG_IMPORT_KEY);
  } catch {
    // private mode
  }
}
