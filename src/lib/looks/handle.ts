import type { Look } from "./types";

const HANDLE_RE = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;

const RESERVED_HANDLES = new Set([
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
  "terms",
  "about",
  "share",
  "storage",
  "sitemap",
  "robots",
  "assets",
  "static",
  "looktag",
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
]);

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
  if (RESERVED_HANDLES.has(handle.replace(/[._-]/g, "")) || /(fuck|shit|cunt|nigger|faggot)/.test(handle.replace(/[._-]/g, ""))) return { ok: false, error: "Can't use that one" };
  return { ok: true, value: handle };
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
