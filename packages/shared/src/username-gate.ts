/**
 * Username onboarding gate (owner decision 2026-12-07), shared by web and native.
 *
 * - `onboarding`: a brand-new Google / Apple / X / native account that has not
 *   picked a username yet. It is sent to the pick-a-username step before the
 *   rest of the app.
 * - Existing accounts are never marked, so an existing user with a username is
 *   never prompted, and an existing user without one keeps the publish/share
 *   fallback prompt instead of this gate.
 */
export type UsernameGateState = {
  signedIn: boolean;
  /** Server says this account still has to pick a username. */
  onboarding: boolean;
};

/** Paths that stay reachable while the gate is up (legal pages, sign-out, the step itself). */
export const USERNAME_GATE_OPEN_PATHS = ["/welcome", "/login", "/logout", "/privacy", "/terms", "/impressum", "/about", "/account-deletion"] as const;

export function usernameGateOpen(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return USERNAME_GATE_OPEN_PATHS.some((open) => path === open || path.startsWith(`${open}/`));
}

/** Where to send the user, or null when they may stay. */
export function usernameGateRedirect(state: UsernameGateState, pathname: string, search = ""): string | null {
  if (!state.signedIn || !state.onboarding) return null;
  if (usernameGateOpen(pathname)) return null;
  const next = `${pathname}${search}`;
  return next && next !== "/" ? `/welcome?next=${encodeURIComponent(next)}` : "/welcome";
}
