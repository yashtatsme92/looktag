/**
 * Profile-link batches: one verification claims every still-open look.
 * Relative imports so node can load this file. Tokens are hashed before storage.
 */
import { PublicError } from "../../lib/errors/public-error.ts";
import type { Sql } from "../../lib/providers/db/types.ts";
import { parseLook, type LookRow } from "../../lib/looks/looks-shared.ts";
import type { Look, ProductTag } from "../../lib/looks/types.ts";
import {
  CLAIM_CODE_MAX_ATTEMPTS,
  CLAIM_CODE_MAX_SENDS,
  CLAIM_CODE_RESEND_MS,
  CLAIM_CODE_TTL_MS,
  CLAIM_EMAIL_MAX_ATTEMPTS,
  CLAIM_EMAIL_MAX_SENDS,
  CLAIM_EMAIL_WINDOW_MS,
  claimCodeRequired,
  claimEmailDetail,
  claimStatus,
  hashClaimCode,
  hashClaimToken,
  isClaimTokenShape,
  maskEmail,
  newClaimCode,
  normalizeClaimCode,
  normalizeClaimEmail,
  openClaimCodeRequired,
  type ClaimStatus,
} from "../../lib/claims/model.ts";
import { assertUsernameReady } from "./username-gate.ts";

export type BatchPreview =
  | {
      status: "valid";
      handle: string;
      open: boolean;
      maskedEmail: string;
      looks: Look[];
    }
  | { status: Exclude<ClaimStatus, "valid"> };

export type BatchStep =
  | { result: "claimed"; lookIds: string[] }
  | { result: "code_sent"; maskedEmail: string }
  | { result: "email_required" }
  | { result: "code_wrong" }
  | { result: "code_expired" }
  | { result: "code_locked" }
  | { result: "unavailable" };

type BatchRow = {
  id: string;
  token_hash: string;
  target_handle: string;
  target_email: string | null;
  expires_at: Date | string;
  used_at: Date | string | null;
  revoked_at: Date | string | null;
  otp_email: string | null;
  otp_user_id: string | null;
  otp_sent_count: number;
};

type Mailer = (message: { to: string; subject: string; text: string }) => Promise<void>;

function withoutPrices(look: Look): Look {
  const strip = (tag: ProductTag): ProductTag => ({
    ...tag,
    price: "",
    offers: tag.offers?.map((offer) => ({ ...offer, price: "" })),
  });
  return { ...look, userId: "", tags: look.tags.map(strip) };
}

async function readBatch(sql: Sql, token: unknown): Promise<BatchRow | null> {
  if (!isClaimTokenShape(token)) return null;
  const rows = await sql<BatchRow>`
    select id, token_hash, target_handle, target_email, expires_at, used_at, revoked_at,
           otp_email, otp_user_id, otp_sent_count
    from look_claim_batches where token_hash = ${hashClaimToken(token)} limit 1
  `;
  return rows[0] ?? null;
}

export async function readBatchPreview(sql: Sql, token: unknown): Promise<BatchPreview> {
  if (!isClaimTokenShape(token)) return { status: "unknown" };
  const batch = await readBatch(sql, token);
  const status = claimStatus(batch);
  if (status !== "valid" || !batch) return { status: status === "valid" ? "unknown" : status };
  const rows = await sql<LookRow>`
    select l.id, l.user_id, l.title, l.caption, l.creator_name, l.image_src, l.image_variants_json,
           l.moods_json, l.tags_json, l.created_at, l.updated_at, l.collection_id, l.crop_json, l.gallery_json
    from look_claims c
    join looks l on l.id = c.look_id
    where c.batch_id = ${batch.id}
      and c.used_at is null and c.revoked_at is null and c.expires_at > now()
      and l.user_id = 'claim-placeholder' and l.published = false
    order by c.created_at asc
  `;
  if (!rows.length) return { status: "unknown" };
  return {
    status: "valid",
    handle: batch.target_handle,
    open: batch.target_email === null,
    maskedEmail: batch.target_email ? maskEmail(batch.target_email) : "",
    looks: rows.map((row) => withoutPrices(parseLook(row))),
  };
}

async function accountFacts(sql: Sql, userId: string) {
  const users = await sql<{ email: string; emailVerified: boolean; name: string }>`
    select email, "emailVerified", name from "user" where id = ${userId} limit 1
  `;
  const accounts = await sql<{ providerId: string }>`select "providerId" from "account" where "userId" = ${userId}`;
  const profiles = await sql<{ display_name: string }>`select display_name from profiles where user_id = ${userId} limit 1`;
  const user = users[0];
  return {
    email: user?.email ?? "",
    emailVerified: Boolean(user?.emailVerified),
    providers: accounts.map((row) => row.providerId),
    creatorName: profiles[0]?.display_name?.trim() || user?.name?.trim() || "Creator",
  };
}

async function emailUsage(sql: Sql, email: string) {
  const rows = await sql<{ sent: number; failed: number }>`
    select count(*) filter (where event = 'otp_sent')::int as sent,
           count(*) filter (where event = 'otp_failed')::int as failed
    from look_claim_events
    where detail = ${claimEmailDetail(email)}
      and created_at > now() - (${CLAIM_EMAIL_WINDOW_MS}::int * interval '1 millisecond')
  `;
  return { sent: Number(rows[0]?.sent ?? 0), failed: Number(rows[0]?.failed ?? 0) };
}

async function defaultMailer(): Promise<Mailer> {
  if ((process.env.NODE_ENV ?? "").trim() === "production" && process.env.EMAIL_PROVIDER?.trim().toLowerCase() !== "resend") {
    throw new Error("Claim verification requires EMAIL_PROVIDER=resend in production.");
  }
  const { send } = await import("../../lib/providers/email/index.ts");
  return (message) => send(message);
}

async function claimedLookIds(sql: Sql, batchId: string, userId: string): Promise<string[]> {
  const rows = await sql<{ look_id: string }>`
    select look_id from look_claims where batch_id = ${batchId} and used_by = ${userId} and used_at is not null
  `;
  return rows.map((row) => row.look_id);
}

async function runComplete(
  sql: Sql,
  token: string,
  userId: string,
  creator: string,
  codeHash: string | null,
  skipCode: boolean,
  email: string | null,
) {
  const rows = await sql<{ status: string }>`
    select look_claim_batch_complete(${hashClaimToken(token)}, ${userId}, ${creator}, ${codeHash}, ${skipCode}, ${email}) as status
  `;
  return rows[0]?.status ?? "unknown";
}

async function sendBatchCode(
  sql: Sql,
  batch: BatchRow,
  userId: string,
  deps: { mail?: Mailer; code?: string },
  openEmail: string | null,
): Promise<{ maskedEmail: string } | { locked: true }> {
  const to = batch.target_email ?? openEmail;
  if (!to) throw new PublicError("Enter your email address.", { status: 400 });
  if (batch.target_email === null) {
    const usage = await emailUsage(sql, to);
    if (usage.failed >= CLAIM_EMAIL_MAX_ATTEMPTS) {
      throw new PublicError("Too many wrong codes for this email. Try again tomorrow.", { status: 429 });
    }
    if (usage.sent >= CLAIM_EMAIL_MAX_SENDS) {
      throw new PublicError("Too many codes for this email. Try again tomorrow.", { status: 429 });
    }
  }
  let mail: Mailer;
  try {
    mail = deps.mail ?? (await defaultMailer());
  } catch {
    throw new PublicError("Could not send the verification code. Please try again.", { status: 502 });
  }
  const code = deps.code ?? newClaimCode();
  const codeHash = hashClaimCode(batch.id, userId, code);
  const rows = await sql<{ reserved: string }>`
    update look_claim_batches set
      otp_hash = ${codeHash},
      otp_user_id = ${userId},
      otp_expires_at = now() + (${CLAIM_CODE_TTL_MS}::int * interval '1 millisecond'),
      otp_sent_count = otp_sent_count + 1,
      otp_last_sent_at = now(),
      otp_email = ${batch.target_email === null ? to : null}
    where id = ${batch.id} and token_hash = ${batch.token_hash}
      and used_at is null and revoked_at is null and expires_at > now()
      and otp_sent_count < ${CLAIM_CODE_MAX_SENDS}
      and otp_attempts < ${CLAIM_CODE_MAX_ATTEMPTS}
      and (otp_last_sent_at is null or otp_last_sent_at <= now() - (${CLAIM_CODE_RESEND_MS}::int * interval '1 millisecond'))
    returning otp_last_sent_at::text as reserved
  `;
  if (!rows[0]) {
    const current = await sql<{ otp_attempts: number; otp_sent_count: number }>`
      select otp_attempts, otp_sent_count from look_claim_batches where id = ${batch.id}
    `;
    if (Number(current[0]?.otp_attempts) >= CLAIM_CODE_MAX_ATTEMPTS) return { locked: true };
    if (Number(current[0]?.otp_sent_count ?? batch.otp_sent_count) >= CLAIM_CODE_MAX_SENDS) {
      throw new PublicError("Too many codes for this link. Ask us for a new link.", { status: 429 });
    }
    throw new PublicError("Wait a minute before asking for a new code.", { status: 429 });
  }
  try {
    await mail({
      to,
      subject: "Your Looktag code",
      text: `Your Looktag code is ${code}. It works for 10 minutes.\n\nYou asked for it to claim the looks someone built for you on Looktag. If that wasn't you, ignore this email.`,
    });
  } catch {
    await sql`
      update look_claim_batches set
        otp_hash = null, otp_user_id = null, otp_expires_at = null, otp_email = null,
        otp_sent_count = greatest(otp_sent_count - 1, 0), otp_last_sent_at = null
      where id = ${batch.id} and otp_hash = ${codeHash} and used_at is null
    `;
    throw new PublicError("Could not send the verification code. Please try again.", { status: 502 });
  }
  try {
    await sql`
      insert into look_claim_events (claim_id, event, actor, detail)
      values (${batch.id}, 'otp_sent', ${userId}, ${batch.target_email === null ? claimEmailDetail(to) : ""})
    `;
  } catch {
    console.error("[claim-batch] Could not record code delivery.");
  }
  return { maskedEmail: maskEmail(to) };
}

function stepFromStatus(status: string, lookIds: string[]): BatchStep {
  if (status === "ok") return { result: "claimed", lookIds };
  if (status === "code_wrong") return { result: "code_wrong" };
  if (status === "code_expired") return { result: "code_expired" };
  if (status === "code_locked") return { result: "code_locked" };
  return { result: "unavailable" };
}

export async function startBatchClaim(
  sql: Sql,
  token: unknown,
  userId: string,
  deps: { mail?: Mailer; code?: string } = {},
  input: { email?: unknown } = {},
): Promise<BatchStep> {
  await assertUsernameReady(sql, userId);
  const batch = await readBatch(sql, token);
  if (claimStatus(batch) !== "valid" || !batch || !isClaimTokenShape(token)) return { result: "unavailable" };
  const facts = await accountFacts(sql, userId);
  if (batch.target_email === null) {
    if (!openClaimCodeRequired(facts)) {
      const status = await runComplete(sql, token, userId, facts.creatorName, null, true, facts.email.trim().toLowerCase());
      return stepFromStatus(status, status === "ok" ? await claimedLookIds(sql, batch.id, userId) : []);
    }
    if (input.email === undefined || input.email === null || input.email === "") return { result: "email_required" };
    const email = normalizeClaimEmail(input.email);
    if (!email) throw new PublicError("Enter a valid email address.", { status: 400 });
    const sent = await sendBatchCode(sql, batch, userId, deps, email);
    if ("locked" in sent) return { result: "code_locked" };
    return { result: "code_sent", maskedEmail: sent.maskedEmail };
  }
  if (!claimCodeRequired({ ...facts, targetEmail: batch.target_email })) {
    const status = await runComplete(sql, token, userId, facts.creatorName, null, true, null);
    return stepFromStatus(status, status === "ok" ? await claimedLookIds(sql, batch.id, userId) : []);
  }
  const sent = await sendBatchCode(sql, batch, userId, deps, null);
  if ("locked" in sent) return { result: "code_locked" };
  return { result: "code_sent", maskedEmail: sent.maskedEmail };
}

export async function confirmBatchClaim(sql: Sql, token: unknown, userId: string, rawCode: unknown): Promise<BatchStep> {
  await assertUsernameReady(sql, userId);
  const batch = await readBatch(sql, token);
  if (claimStatus(batch) !== "valid" || !batch || !isClaimTokenShape(token)) return { result: "unavailable" };
  const code = normalizeClaimCode(rawCode);
  if (batch.target_email === null && batch.otp_email && batch.otp_user_id === userId) {
    if ((await emailUsage(sql, batch.otp_email)).failed >= CLAIM_EMAIL_MAX_ATTEMPTS) return { result: "code_locked" };
  }
  const facts = await accountFacts(sql, userId);
  const status = await runComplete(
    sql,
    token,
    userId,
    facts.creatorName,
    code ? hashClaimCode(batch.id, userId, code) : null,
    false,
    null,
  );
  return stepFromStatus(status, status === "ok" ? await claimedLookIds(sql, batch.id, userId) : []);
}

export async function resendBatchCode(
  sql: Sql,
  token: unknown,
  userId: string,
  deps: { mail?: Mailer; code?: string } = {},
  input: { email?: unknown } = {},
): Promise<BatchStep> {
  await assertUsernameReady(sql, userId);
  const batch = await readBatch(sql, token);
  if (claimStatus(batch) !== "valid" || !batch || !isClaimTokenShape(token)) return { result: "unavailable" };
  let openEmail: string | null = null;
  if (batch.target_email === null) {
    openEmail = input.email ? normalizeClaimEmail(input.email) : batch.otp_user_id === userId ? batch.otp_email : null;
    if (input.email && !openEmail) throw new PublicError("Enter a valid email address.", { status: 400 });
    if (!openEmail) return { result: "email_required" };
  }
  const sent = await sendBatchCode(sql, batch, userId, deps, openEmail);
  if ("locked" in sent) return { result: "code_locked" };
  return { result: "code_sent", maskedEmail: sent.maskedEmail };
}
