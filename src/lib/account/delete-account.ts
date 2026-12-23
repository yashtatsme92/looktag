import type { Sql } from "@/lib/providers/db/types";

export type AccountPhotoRow = { image_variants_json: string | null; gallery_json: string | null };

/**
 * Remove one signed-in account and the personal rows that belong to it.
 * Other users' looks, saves of remaining looks, and houses stay in place.
 * Callers run this inside a transaction.
 */
export async function deleteUserAccount(
  sql: Sql,
  userId: string,
  email: string | null,
): Promise<void> {
  await sql`update feedback set user_id = null, username = null, reply_email = null where user_id = ${userId}`;
  await sql`update fashion_labels set owner_user_id = null where owner_user_id = ${userId}`;
  await sql`update look_claims set used_by = null where used_by = ${userId}`;
  await sql`update look_claims set otp_user_id = null, otp_hash = null, otp_expires_at = null where otp_user_id = ${userId}`;
  await sql`update username_audit set user_id = null where user_id = ${userId}`;
  await sql`update username_audit set actor_id = null where actor_id = ${userId}`;
  await sql`update username_redirects set user_id = null where user_id = ${userId}`;
  await sql`delete from ugc_reports where reporter_user_id = ${userId} or (target_type = 'user' and target_id = ${userId})`;
  await sql`delete from user_blocks where blocker_user_id = ${userId} or blocked_user_id = ${userId}`;
  if (email) {
    await sql`delete from verification where identifier = ${email}`;
  }
  await sql`delete from looks where user_id = ${userId}`;
  await sql`delete from profiles where user_id = ${userId}`;
  await sql`delete from username_onboarding where user_id = ${userId}`;
  await sql`delete from "session" where "userId" = ${userId}`;
  await sql`delete from "account" where "userId" = ${userId}`;
  await sql`delete from "user" where id = ${userId}`;
}

export async function listAccountPhotos(sql: Sql, userId: string): Promise<AccountPhotoRow[]> {
  return sql<AccountPhotoRow>`
    select image_variants_json, gallery_json from looks where user_id = ${userId}
  `;
}
