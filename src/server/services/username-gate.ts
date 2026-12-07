/**
 * The one onboarding gate for writes (owner decision 2026-12-07).
 *
 * A brand-new Google / Apple / X / native account has no username until it
 * picks one. Until then every write that saves, follows, merges a guest
 * library or publishes refuses with 403. Services call this, so the HTTP
 * handlers (cookie and bearer) and the web server functions all share it.
 * Existing accounts are never marked, so they always pass.
 */
import { PublicError } from "../../lib/errors/public-error.ts";
import type { Sql } from "../../lib/providers/db/types.ts";
import { usernameOnboardingNeeded } from "../../lib/usernames/signup.server.ts";

export const USERNAME_FIRST = "Pick a username first.";

export async function assertUsernameReady(sql: Sql, userId: string): Promise<void> {
  if (await usernameOnboardingNeeded(sql, userId)) {
    throw new PublicError(USERNAME_FIRST, { status: 403 });
  }
}
