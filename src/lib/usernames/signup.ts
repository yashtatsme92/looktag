/**
 * Username-at-sign-up rules that need no database (owner decision 2026-12-07).
 * The database (migration 0021) is the source of truth for reserved words,
 * House handles and availability; this only rejects obviously bad input early
 * with the same rules as the settings picker (`parseHandle`).
 */
import { parseHandle } from "../looks/handle.ts";

export const USERNAME_REQUIRED = "Pick a username.";
export const USERNAME_INVALID = "Can't use that one";
export const USERNAME_TAKEN = "That one's taken";

export type SignupUsername = { ok: true; value: string } | { ok: false; code: "USERNAME_REQUIRED" | "USERNAME_INVALID"; message: string };

/** Reads `username` (or legacy `handle`) from a sign-up body. */
export function signupUsernameFromBody(body: unknown): SignupUsername {
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const raw = typeof record.username === "string" ? record.username : typeof record.handle === "string" ? record.handle : "";
  if (!raw.trim().replace(/^@/, "")) return { ok: false, code: "USERNAME_REQUIRED", message: USERNAME_REQUIRED };
  const parsed = parseHandle(raw);
  if (!parsed.ok) return { ok: false, code: "USERNAME_INVALID", message: USERNAME_INVALID };
  return { ok: true, value: parsed.value };
}

export type UsernameDbFailure = { code: "USERNAME_REQUIRED" | "USERNAME_INVALID" | "USERNAME_TAKEN"; message: string };

/** Maps a migration-0019/0021 exception to a public message, or null when it is not a username error. */
export function usernameDbFailure(error: unknown): UsernameDbFailure | null {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (message.includes("username_required")) return { code: "USERNAME_REQUIRED", message: USERNAME_REQUIRED };
  if (message.includes("username_invalid")) return { code: "USERNAME_INVALID", message: USERNAME_INVALID };
  if (message.includes("username_taken") || message.includes("duplicate key")) return { code: "USERNAME_TAKEN", message: USERNAME_TAKEN };
  return null;
}

/** Better Auth endpoint path for email sign-up (with or without the /api/auth mount). */
export function isEmailSignupPath(path: unknown): boolean {
  return typeof path === "string" && /(^|\/)sign-up\/email$/.test(path.replace(/\?.*$/, ""));
}
