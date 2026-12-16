/**
 * Pre-built creator looks: pure rules shared by the claim service, the admin
 * script and tests. Server-only (node:crypto). Nothing here touches the DB.
 */
import { createHash, randomBytes, randomInt } from "node:crypto";

/** Owner of a pre-built look until a creator claims it (no FK on looks.user_id). */
export const CLAIM_PLACEHOLDER_USER_ID = "claim-placeholder";
export const CLAIM_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const CLAIM_CLEANUP_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
export const CLAIM_CODE_TTL_MS = 10 * 60 * 1000;
/** Keep in sync with look_claim_complete() in migrations/0028_open_claims.sql. */
export const CLAIM_CODE_MAX_ATTEMPTS = 5;
export const CLAIM_CODE_MAX_SENDS = 5;
export const CLAIM_CODE_RESEND_MS = 60 * 1000;
/** Open claims: codes sent to, and wrong codes entered for, one address across all claims. */
export const CLAIM_EMAIL_WINDOW_MS = 24 * 60 * 60 * 1000;
export const CLAIM_EMAIL_MAX_SENDS = CLAIM_CODE_MAX_SENDS;
export const CLAIM_EMAIL_MAX_ATTEMPTS = CLAIM_CODE_MAX_ATTEMPTS;

/** Providers whose email we accept as proof of inbox ownership. X and email/password never count. */
export const VERIFIED_EMAIL_PROVIDERS = new Set(["google", "apple", "grok-google", "grok-apple"]);

export type ClaimStatus = "valid" | "expired" | "used" | "revoked" | "unknown";

export type ClaimStateRow = {
  expires_at: Date | string | number;
  used_at: Date | string | number | null;
  revoked_at: Date | string | number | null;
};

/** 32 random bytes, base64url. Shown once; only its hash is stored. */
export function newClaimToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashClaimToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Tokens are 43 base64url chars. Anything else is unknown without a DB read. */
export function isClaimTokenShape(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}

function toMs(value: Date | string | number): number {
  return value instanceof Date ? value.getTime() : typeof value === "number" ? value : Date.parse(value);
}

/** Revoked wins over used, used over expired. */
export function claimStatus(row: ClaimStateRow | null | undefined, now = Date.now()): ClaimStatus {
  if (!row) return "unknown";
  if (row.revoked_at != null) return "revoked";
  if (row.used_at != null) return "used";
  if (toMs(row.expires_at) <= now) return "expired";
  return "valid";
}

export function newClaimCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Bound to the claim and the account that asked for it, so a code can't be replayed elsewhere. */
export function hashClaimCode(claimId: string, userId: string, code: string): string {
  return createHash("sha256").update(`${claimId}:${userId}:${code}`, "utf8").digest("hex");
}

export function normalizeClaimCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/\s+/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}

export function sameEmail(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = (a ?? "").trim().toLowerCase();
  return left !== "" && left === (b ?? "").trim().toLowerCase();
}

/**
 * The code is always required, except when the account's email is verified by
 * Google or Apple and equals the target email (case-insensitive).
 */
export function claimCodeRequired(input: {
  email: string | null | undefined;
  emailVerified: boolean;
  providers: string[];
  targetEmail: string;
}): boolean {
  const verifiedProvider = input.providers.some((id) => VERIFIED_EMAIL_PROVIDERS.has(id));
  return !(verifiedProvider && input.emailVerified && sameEmail(input.email, input.targetEmail));
}

/** "v***@g***.com" — enough for the creator to recognise, not enough to read it off a forwarded link. */
export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.trim().split("@");
  const dot = domain.lastIndexOf(".");
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : "";
  const head = (value: string) => (value ? `${value[0]}***` : "***");
  return `${head(local)}@${head(host)}${tld}`;
}

/**
 * Open claims (no target email): the code is required unless the signed-in
 * account's email is verified by Google or Apple. That proves the same thing
 * the code would: the claimant owns the address the claim is recorded with.
 */
export function openClaimCodeRequired(input: {
  email: string | null | undefined;
  emailVerified: boolean;
  providers: string[];
}): boolean {
  const verifiedProvider = input.providers.some((id) => VERIFIED_EMAIL_PROVIDERS.has(id));
  return !(verifiedProvider && input.emailVerified && isValidEmail(input.email ?? ""));
}

/** Lower-cased, trimmed address, or null when it isn't one. */
export function normalizeClaimEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim().toLowerCase();
  return value.length <= 254 && isValidEmail(value) ? value : null;
}

/** Event detail for per-email limits. Matches look_claim_complete(): 'email:' || sha256(lower(trim(email))). */
export function claimEmailDetail(email: string): string {
  return "email:" + createHash("sha256").update(email.trim().toLowerCase(), "utf8").digest("hex");
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
