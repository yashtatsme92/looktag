/** Database side of username-at-sign-up (migration 0021). */
import type { Sql } from "../providers/db/types.ts";

/** Atomic reservation for an email sign-up. Throws username_invalid / username_taken. */
export async function reserveSignupUsername(sql: Sql, username: string, email: string): Promise<string> {
  const rows = await sql<{ name: string }>`select username_reserve_signup(${username}, ${email}) as name`;
  return rows[0]?.name ?? username;
}

/** Turns the reservation into the new account's profile. */
export async function claimSignupUsername(
  sql: Sql,
  input: { userId: string; displayName: string; username: string; email: string; city?: string | null },
): Promise<string> {
  const rows = await sql<{ name: string }>`
    select username_claim_signup(${input.userId}, ${input.displayName}, ${input.username}, ${input.email}, ${input.city ?? null}) as name`;
  return rows[0]?.name ?? input.username;
}

/** Marks a brand-new non-email account as needing the pick-a-username step. */
export async function markUsernameOnboarding(sql: Sql, userId: string): Promise<void> {
  await sql`insert into username_onboarding (user_id)
    select ${userId} where not exists (select 1 from profiles where user_id = ${userId})
    on conflict (user_id) do nothing`;
}

/** True while a new OAuth/native account has not picked a username. */
export async function usernameOnboardingNeeded(sql: Sql, userId: string): Promise<boolean> {
  const rows = await sql<{ needed: boolean }>`
    select exists (select 1 from username_onboarding o where o.user_id = ${userId}
      and not exists (select 1 from profiles p where p.user_id = o.user_id)) as needed`;
  return Boolean(rows[0]?.needed);
}

/** First username for an account without a profile (onboarding step or native). */
export async function chooseFirstUsername(sql: Sql, userId: string, username: string): Promise<string> {
  const existing = await sql<{ handle: string }>`select handle from profiles where user_id = ${userId} limit 1`;
  if (existing[0]?.handle) return existing[0].handle;
  const users = await sql<{ name: string }>`select name from "user" where id = ${userId} limit 1`;
  const display = users[0]?.name?.trim() || "Creator";
  await sql`select username_save_profile(${userId}, ${display}, ${username}, null, null)`;
  const rows = await sql<{ handle: string }>`select handle from profiles where user_id = ${userId} limit 1`;
  return rows[0]?.handle ?? username;
}
