import type { Look } from "./types";

const HANDLE_RE = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;

/** Punctuation-stripped forms. `account-deletion` reserves `accountdeletion`. */
export const RESERVED_HANDLE_LIST = [
  "admin",
  "api",
  "create",
  "creator",
  "editorial",
  "help",
  "houses",
  "house",
  "look",
  "looks",
  "login",
  "logout",
  "signup",
  "privacy",
  "out",
  "terms",
  "about",
  "share",
  "story",
  "storage",
  "sitemap",
  "robots",
  "assets",
  "static",
  "looktag",
  "og",
  "thelooktag",
  "official",
  "team",
  "staff",
  "grok",
  "null",
  "me",
  "profile",
  "rank",
  "settings",
  "studio",
  "support",
  "you",
  "accountdeletion",
  "creators",
  "design",
  "echo",
  "impressum",
  "llms",
  "preview",
  "welcome",
  "favicon",
  "manifest",
  "sw",
  "icons",
] as const;

const RESERVED_HANDLES = new Set<string>(RESERVED_HANDLE_LIST);

/** Single-segment app routes that must never be treated as a creator profile. */
export const STATIC_ROOT_PATHS = [
  "/",
  "/about",
  "/account-deletion",
  "/admin",
  "/api",
  "/create",
  "/creators",
  "/design",
  "/echo",
  "/house",
  "/houses",
  "/impressum",
  "/login",
  "/looks",
  "/og",
  "/preview",
  "/privacy",
  "/rank",
  "/settings",
  "/terms",
  "/welcome",
  "/robots.txt",
  "/sitemap.xml",
  "/llms.txt",
  "/favicon.ico",
] as const;

const STATIC_ROOT = new Set<string>(STATIC_ROOT_PATHS);

export type HandleParse = { ok: true; value: string } | { ok: false; error: string };

export function slugHandle(name: string, max = 24): string {
  return name
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, max);
}

export function suggestHandle(name: string): string {
  return slugHandle(name, 24);
}

export function parseHandle(raw: string): HandleParse {
  const handle = raw.trim().replace(/^@/, "").toLowerCase();
  if (handle.length < 3 || handle.length > 24 || !HANDLE_RE.test(handle)) return { ok: false, error: "Can't use that one" };
  if (handle.includes(".php")) return { ok: false, error: "Can't use that one" };
  const flat = handle.replace(/[._-]/g, "");
  // Exact reserved names and punctuation-stripped impersonation stay blocked.
  // A reserved first segment alone does not block dotted handles such as design.x.
  if (
    RESERVED_HANDLES.has(handle) ||
    RESERVED_HANDLES.has(flat) ||
    STATIC_ROOT.has(`/${handle}`) ||
    /(fuck|shit|cunt|nigger|faggot)/.test(flat)
  ) {
    return { ok: false, error: "Can't use that one" };
  }
  return { ok: true, value: handle };
}

function decodeHandleParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** True when an `/<handle>` param can be a creator lookup rather than a generic 404. */
export function canLookupPublicCreatorHandle(raw: string): boolean {
  const segment = decodeHandleParam(raw).trim();
  if (!segment || /[\\/]/.test(segment) || /\.php/i.test(segment)) return false;
  return isCreatorHandlePath(`/${segment}`);
}

/** `/ @` aliases must not carry a slash or backslash into the redirect target. */
export function isUnsafeAtHandleParam(raw: string): boolean {
  const decoded = decodeHandleParam(raw);
  return /[\\/]/.test(raw) || /[\\/]/.test(decoded) || /%(?:2f|5c)/i.test(raw);
}

function pathOnly(pathname: string): string {
  const cut = pathname.split(/[?#]/)[0] ?? pathname;
  if (cut.length > 1 && cut.endsWith("/")) return cut.slice(0, -1);
  return cut;
}

/**
 * True for `/@<slug>` and for a single-segment `/<handle>` that is a valid
 * non-reserved handle. `editorial` is reserved for sign-up but still a profile path.
 * Static app routes (`/about`, `/robots.txt`, …) are never creator pages.
 */
export function isCreatorHandlePath(pathname: string): boolean {
  let path = pathOnly(pathname);
  try {
    path = decodeURIComponent(path);
  } catch {
    // keep the raw path
  }
  if (/^\/@[^/]+$/.test(path)) return true;
  const match = /^\/([^/]+)$/.exec(path);
  if (!match) return false;
  const segment = match[1] ?? "";
  if (STATIC_ROOT.has(`/${segment.toLowerCase()}`)) return false;
  if (segment.toLowerCase() === "editorial") return true;
  return parseHandle(segment).ok;
}

export function makeHandle(name: string, _userId: string): string {
  const base = name.includes("@") ? "" : name.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^[^a-z]+/, "").slice(0, 24);
  return base.length >= 3 && parseHandle(base).ok ? base : "creator";
}

export function emptySelfProfile(input: {
  userId: string;
  displayName: string;
  handle?: string;
  city?: string;
  bio?: string;
}): {
  creator: {
    userId: string;
    displayName: string;
    handle: string;
    city: string;
    bio: string;
    linkUrl: string;
    instagramHandle: string;
    looks: number;
    lookCount: number;
    followerCount: number;
    pins: number;
    compared: number;
    score: number;
  };
  looks: Look[];
} {
  const displayName = input.displayName.trim() || "Creator";
  return {
    creator: {
      userId: input.userId,
      displayName,
      handle: input.handle?.trim() || makeHandle(displayName, input.userId),
      city: input.city?.trim() || "",
      bio: input.bio?.trim() || "",
      linkUrl: "",
      instagramHandle: "",
      looks: 0,
      lookCount: 0,
      followerCount: 0,
      pins: 0,
      compared: 0,
      score: 0,
    },
    looks: [],
  };
}