/** In-app history index from TanStack Router, when the entry is tagged. */
export function inAppHistoryIndex(state: unknown): number | null {
  if (!state || typeof state !== "object") return null;
  const index = (state as { __TSR_index?: unknown }).__TSR_index;
  return typeof index === "number" && Number.isFinite(index) ? index : null;
}

/**
 * Back should stay in Looktag. Browser history.length counts the page you
 * came from outside the app, so it is not a safe signal.
 */
export function shouldUseHistoryBack(state: unknown): boolean {
  const index = inAppHistoryIndex(state);
  return index !== null && index > 0;
}

const EDIT_RETURN_KEY = "looktag-edit-return";

type EditReturnStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function editReturnStorage(storage?: EditReturnStorage | null): EditReturnStorage | null {
  if (storage) return storage;
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** Remember that Edit was opened from this look, so Back can pop instead of stacking. */
export function markEditOpenedFromLook(lookId: string, storage?: EditReturnStorage | null) {
  editReturnStorage(storage)?.setItem(EDIT_RETURN_KEY, lookId);
}

/**
 * Leaving Edit must not push the look on top of the editor.
 * That stack makes Back alternate between Edit look and View look.
 * Pop only when this visit started from the look. Otherwise replace.
 */
export function leaveEditMode(
  state: unknown,
  lookId: string,
  storage?: EditReturnStorage | null,
): "back" | "replace" {
  const box = editReturnStorage(storage);
  const fromLook = box?.getItem(EDIT_RETURN_KEY) === lookId;
  if (fromLook) box?.removeItem(EDIT_RETURN_KEY);
  if (fromLook && shouldUseHistoryBack(state)) return "back";
  return "replace";
}

export const LOOK_ORIGIN_KEY = "looktag-look-origin";
export const LOOK_RESTORE_KEY = "looktag-look-restore";

export type LookOriginKind =
  | "for-you"
  | "following"
  | "creator"
  | "houses"
  | "you-saved"
  | "you-drafts"
  | "echo"
  | "other";

export type YouPaneName = "saved" | "drafts" | "profile";
export type HomeTabName = "feed" | "following";

export type LookOriginSnapshot = {
  href: string;
  pathname: string;
  search: string;
  hash: string;
  scrollY: number;
  mainScroll: number;
  feedScroll: number | null;
  tileId: string | null;
  kind: LookOriginKind;
  youPane: YouPaneName | null;
  homeTab: HomeTabName | null;
};

export type LookBackAction = "history" | "home";

type OriginStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function originStorage(storage?: OriginStorage | null): OriginStorage | null {
  if (storage) return storage;
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

export function isLookDetailPath(pathname: string): boolean {
  return /^\/looks\/[^/]+$/.test(pathname);
}

export function isEchoOriginPath(pathname: string): boolean {
  return /^\/echo\/[^/]+$/.test(pathname);
}

function searchParams(search: string): URLSearchParams {
  const raw = search.startsWith("?") ? search.slice(1) : search;
  return new URLSearchParams(raw);
}

export function homeTabFromLocation(pathname: string, search: string, hash: string): HomeTabName | null {
  if (pathname !== "/") return null;
  if (hash.replace(/^#/, "").startsWith("echo")) return null;
  return searchParams(search).get("tab") === "following" ? "following" : "feed";
}

export function youPaneFromLocation(pathname: string, search: string): YouPaneName | null {
  if (pathname !== "/login") return null;
  const pane = searchParams(search).get("pane");
  if (pane === "drafts" || pane === "profile" || pane === "saved") return pane;
  return "saved";
}

/** Classify the page a look was opened from, for Back restoration. */
export function classifyLookOrigin(pathname: string, search = "", hash = ""): LookOriginKind {
  if (isEchoOriginPath(pathname)) return "echo";
  if (isLookDetailPath(pathname) && searchParams(search).get("echo") === "1") return "echo";
  if (pathname === "/" && hash.replace(/^#/, "").startsWith("echo")) return "echo";
  if (pathname === "/") return homeTabFromLocation(pathname, search, hash) === "following" ? "following" : "for-you";
  if (pathname.startsWith("/houses")) return "houses";
  if (pathname.startsWith("/creators/")) return "creator";
  if (pathname === "/login") return youPaneFromLocation(pathname, search) === "drafts" ? "you-drafts" : "you-saved";
  if (/^\/@[^/]+$/.test(pathname) || /^\/[a-z][a-z0-9._-]*$/.test(pathname)) return "creator";
  return "other";
}

export function hrefOf(pathname: string, search = "", hash = ""): string {
  const query = !search ? "" : search.startsWith("?") ? search : `?${search}`;
  const fragment = !hash ? "" : hash.startsWith("#") ? hash : `#${hash}`;
  return `${pathname}${query}${fragment}`;
}

export function readLookOrigin(storage?: OriginStorage | null): LookOriginSnapshot | null {
  const raw = originStorage(storage)?.getItem(LOOK_ORIGIN_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as LookOriginSnapshot;
    if (!parsed || typeof parsed.pathname !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeLookOrigin(snapshot: LookOriginSnapshot, storage?: OriginStorage | null) {
  originStorage(storage)?.setItem(LOOK_ORIGIN_KEY, JSON.stringify(snapshot));
}

export function clearLookOrigin(storage?: OriginStorage | null) {
  const box = originStorage(storage);
  box?.removeItem(LOOK_ORIGIN_KEY);
  box?.removeItem(LOOK_RESTORE_KEY);
}

export function markLookRestorePending(storage?: OriginStorage | null) {
  originStorage(storage)?.setItem(LOOK_RESTORE_KEY, "1");
}

export function isLookRestorePending(storage?: OriginStorage | null): boolean {
  return originStorage(storage)?.getItem(LOOK_RESTORE_KEY) === "1";
}

export function consumeLookRestore(storage?: OriginStorage | null): LookOriginSnapshot | null {
  const box = originStorage(storage);
  if (!box || box.getItem(LOOK_RESTORE_KEY) !== "1") return null;
  box.removeItem(LOOK_RESTORE_KEY);
  return readLookOrigin(box);
}

export function resolveLookBackAction(state: unknown): LookBackAction {
  return shouldUseHistoryBack(state) ? "history" : "home";
}

type ScrollReader = {
  scrollY: number;
  mainScroll: number;
  feedScroll: number | null;
};

export function readSurfaceScroll(doc: Document | null = typeof document === "undefined" ? null : document): ScrollReader {
  if (!doc) return { scrollY: 0, mainScroll: 0, feedScroll: null };
  const view = doc.defaultView;
  const main = doc.getElementById("native-main");
  const feed = doc.querySelector<HTMLElement>("[data-scroll-restoration-id='feed'], .echo-snap");
  return {
    scrollY: view?.scrollY ?? 0,
    mainScroll: main?.scrollTop ?? 0,
    feedScroll: feed ? feed.scrollTop : null,
  };
}

export function captureLookOrigin(
  input: {
    pathname: string;
    search?: string;
    hash?: string;
    tileId?: string | null;
    scroll?: ScrollReader;
  },
  storage?: OriginStorage | null,
): LookOriginSnapshot {
  const search = input.search ?? "";
  const hash = input.hash ?? "";
  const scroll = input.scroll ?? readSurfaceScroll();
  const snapshot: LookOriginSnapshot = {
    href: hrefOf(input.pathname, search, hash),
    pathname: input.pathname,
    search: search.startsWith("?") || !search ? search : `?${search}`,
    hash: hash.startsWith("#") || !hash ? hash : `#${hash}`,
    scrollY: scroll.scrollY,
    mainScroll: scroll.mainScroll,
    feedScroll: scroll.feedScroll,
    tileId: input.tileId ?? null,
    kind: classifyLookOrigin(input.pathname, search, hash),
    youPane: youPaneFromLocation(input.pathname, search),
    homeTab: homeTabFromLocation(input.pathname, search, hash),
  };
  writeLookOrigin(snapshot, storage);
  return snapshot;
}

export function applyLookOriginScroll(snapshot: LookOriginSnapshot, doc: Document | null = typeof document === "undefined" ? null : document) {
  if (!doc) return;
  const view = doc.defaultView;
  const main = doc.getElementById("native-main");
  const feed = doc.querySelector<HTMLElement>("[data-scroll-restoration-id='feed'], .echo-snap");
  if (feed && snapshot.feedScroll != null) feed.scrollTop = snapshot.feedScroll;
  if (main) main.scrollTop = snapshot.mainScroll;
  view?.scrollTo(0, snapshot.scrollY);
}

export function resetHomeScroll(doc: Document | null = typeof document === "undefined" ? null : document) {
  if (!doc) return;
  const view = doc.defaultView;
  const main = doc.getElementById("native-main");
  const feed = doc.querySelector<HTMLElement>("[data-scroll-restoration-id='feed'], .echo-snap");
  if (feed) feed.scrollTop = 0;
  if (main) main.scrollTop = 0;
  view?.scrollTo(0, 0);
}

type LeaveLookRouter = {
  history: { back: () => void; state?: unknown };
};

type LeaveLookNavigate = (opts: {
  to: "/";
  search?: Record<string, never>;
  hash?: string;
  replace?: boolean;
  resetScroll?: boolean;
}) => unknown;


/**
 * Shared Back from look detail. In-app history pops to the captured origin.
 * A reload or deep link replaces the look with Home For you at the top.
 */
export function leaveLookDetail(options: {
  historyState: unknown;
  router: LeaveLookRouter;
  navigate: LeaveLookNavigate;
  storage?: OriginStorage | null;
}): LookBackAction {
  const action = resolveLookBackAction(options.historyState);
  if (action === "history") {
    markLookRestorePending(options.storage);
    options.router.history.back();
    return action;
  }
  clearLookOrigin(options.storage);
  void options.navigate({ to: "/", search: {}, hash: "", replace: true, resetScroll: true });
  resetHomeScroll();
  return action;
}
