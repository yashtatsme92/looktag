import { GATE_SESSION_MARKER_COOKIE } from "./gate-session-marker.ts";

/** Same name as `SESSION_TOKEN_COOKIE` in `server.ts`. Kept here so cookie clearing stays dependency-light. */
const SESSION_TOKEN_COOKIE = "__Host-grok-auth.session_token";

/** Auth cookies the browser must drop after the account is gone. */
export const AUTH_COOKIES_TO_CLEAR = [
  SESSION_TOKEN_COOKIE,
  "__Host-grok-auth.session_data",
  "__Host-grok-auth.account_data",
  "__Host-grok-auth.dont_remember",
  GATE_SESSION_MARKER_COOKIE,
] as const;

/**
 * `__Host-` cookies need Secure + Path=/ and no Domain. The gate marker is
 * readable from script, so it is cleared without HttpOnly.
 */
export function clearedAuthCookieHeaders(): string[] {
  return AUTH_COOKIES_TO_CLEAR.map((name) => {
    const httpOnly = name === GATE_SESSION_MARKER_COOKIE ? "" : "; HttpOnly";
    return `${name}=; Max-Age=0; Path=/; Secure; SameSite=Lax${httpOnly}`;
  });
}

export function appendClearedAuthCookies(headers: Headers): void {
  for (const cookie of clearedAuthCookieHeaders()) {
    headers.append("set-cookie", cookie);
  }
}
