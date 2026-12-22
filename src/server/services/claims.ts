/**
 * Pre-built creator looks: preview, code and claim (owner decision 2026-12-11).
 * Relative imports only, so node tests can load this file directly.
 */
import { PublicError } from "../../lib/errors/public-error.ts";
import type { Sql } from "../../lib/providers/db/types.ts";
import { parseLook, type LookRow } from "../../lib/looks/looks-shared.ts";
import type { Look } from "../../lib/looks/types.ts";
import {
  CLAIM_CODE_MAX_SENDS,
  CLAIM_CODE_MAX_ATTEMPTS,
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

export type ClaimRow = {
  id: string;
  look_id: string;
  token_hash: string;
  /** null = open claim: the first person to verify an email claims it. */
  target_email: string | null;
  otp_email: string | null;
  otp_user_id: string | null;
  target_handle: string;
  source_url: string;
  credit_text: string;
  consent_note: string;
  expires_at: Date | string;
  used_at: Date | string | null;
  used_by: string | null;
  revoked_at: Date | string | null;
  otp_sent_count: number;
  created_at: Date | string;
};

export type ClaimPreview =
  | { status: "valid"; look: Look; credit: string; maskedEmail: string; open: boolean }
  | { status: Exclude<ClaimStatus, "valid"> };

export type ClaimStep =
  | { result: "claimed"; lookId: string }
  | { result: "code_sent"; maskedEmail: string }
  | { result: "email_required" }
  | { result: "code_wrong"; attemptsLeft?: number }
  | { result: "code_expired" }
  | { result: "code_locked" }
  | { result: "unavailable" };

type Mailer = (message: { to: string; subject: string; text: string; html?: string }) => Promise<void>;

export const CLAIM_UNAVAILABLE = "This link no longer works. Ask us for a new one.";

export async function readClaimByToken(sql: Sql, token: unknown): Promise<ClaimRow | null> {
  if (!isClaimTokenShape(token)) return null;
  const rows = await sql<ClaimRow>`
    select id, look_id, token_hash, target_email, otp_email, otp_user_id, target_handle, source_url, credit_text, consent_note,
           expires_at, used_at, used_by, revoked_at, otp_sent_count, created_at
    from look_claims where token_hash = ${hashClaimToken(token)} limit 1
  `;
  return rows[0] ?? null;
}

/** Reads only. Non-valid links return just their status (the page shows one neutral screen). */
export async function readClaimPreview(sql: Sql, token: unknown): Promise<ClaimPreview> {
  const claim = await readClaimByToken(sql, token);
  const status = claimStatus(claim);
  if (status !== "valid" || !claim) return { status: status as Exclude<ClaimStatus, "valid"> };
  const rows = await sql<LookRow>`
    select id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json,
           created_at, updated_at, collection_id, crop_json, gallery_json
    from looks where id = ${claim.look_id} and user_id = 'claim-placeholder' and published = false limit 1
  `;
  if (!rows[0]) return { status: "unknown" };
  const look = parseLook(rows[0]);
  return { status: "valid", look: { ...look, userId: "" }, credit: claim.credit_text,
    maskedEmail: claim.target_email ? maskEmail(claim.target_email) : "", open: claim.target_email === null };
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

async function logEvent(sql: Sql, claimId: string, event: string, actor: string | null, detail = "") {
  await sql`insert into look_claim_events (claim_id, event, actor, detail) values (${claimId}, ${event}, ${actor}, ${detail})`;
}

async function runComplete(
  sql: Sql, token: string, userId: string, creator: string, codeHash: string | null, skipCode: boolean, email: string | null = null,
) {
  const rows = await sql<{ status: string }>`
    select look_claim_complete(${hashClaimToken(token)}, ${userId}, ${creator}, ${codeHash}, ${skipCode}, ${email}) as status
  `;
  return rows[0]?.status ?? "unknown";
}

async function defaultMailer(): Promise<Mailer> {
  if ((process.env.NODE_ENV ?? "").trim() === "production" && process.env.EMAIL_PROVIDER?.trim().toLowerCase() !== "resend") {
    throw new Error("Claim verification requires EMAIL_PROVIDER=resend in production.");
  }
  const { send } = await import("../../lib/providers/email/index.ts");
  return (message) => send(message);
}

/** Open claims: codes sent to / wrong codes entered for one address in the last 24 hours, across all claims. */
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

/**
 * Send a 6-digit code. Email-bound claims: to the target email. Open claims:
 * to the address the claimant entered (openEmail). Rate-limited per claim in
 * the DB, and per address for open claims.
 */
export async function sendClaimCode(
  sql: Sql,
  claim: ClaimRow,
  userId: string,
  deps: { mail?: Mailer; code?: string } = {},
  openEmail: string | null = null,
): Promise<{ maskedEmail: string } | { locked: true }> {
  const to = claim.target_email ?? openEmail;
  if (!to) throw new PublicError("Enter your email address.", { status: 400 });
  if (claim.target_email === null) {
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
  const codeHash = hashClaimCode(claim.id, userId, code);
  const rows = await sql<{
    otp_hash: string | null; otp_user_id: string | null; otp_expires_at: string | null;
    otp_last_sent_at: string | null; otp_email: string | null; reserved_at: string;
  }>`
    with previous as (
      select id, otp_hash, otp_user_id, otp_expires_at, otp_last_sent_at, otp_email
      from look_claims
      where id = ${claim.id} and token_hash = ${claim.token_hash}
        and used_at is null and revoked_at is null and expires_at > now()
        and otp_sent_count < ${CLAIM_CODE_MAX_SENDS}
        and otp_attempts < ${CLAIM_CODE_MAX_ATTEMPTS}
        and (otp_last_sent_at is null or otp_last_sent_at <= now() - (${CLAIM_CODE_RESEND_MS}::int * interval '1 millisecond'))
      for update
    )
    update look_claims c set
      otp_hash = ${codeHash},
      otp_user_id = ${userId},
      otp_expires_at = now() + (${CLAIM_CODE_TTL_MS}::int * interval '1 millisecond'),
      otp_sent_count = c.otp_sent_count + 1,
      otp_last_sent_at = now(),
      otp_email = ${claim.target_email === null ? to : null}
    from previous p where c.id = p.id
    returning p.otp_hash, p.otp_user_id, p.otp_expires_at::text, p.otp_last_sent_at::text, p.otp_email,
      c.otp_last_sent_at::text as reserved_at
  `;
  if (!rows[0]) {
    const current = await sql<{ otp_attempts: number }>`select otp_attempts from look_claims where id = ${claim.id}`;
    if (Number(current[0]?.otp_attempts) >= CLAIM_CODE_MAX_ATTEMPTS) return { locked: true };
    if (Number(claim.otp_sent_count) >= CLAIM_CODE_MAX_SENDS) {
      throw new PublicError("Too many codes for this link. Ask us for a new link.", { status: 429 });
    }
    throw new PublicError("Wait a minute before asking for a new code.", { status: 429 });
  }
  try {
    await mail({
      to,
      subject: "Your Looktag code",
      text: `Your Looktag code is ${code}. It works for 10 minutes.\n\nYou asked for it to claim a look someone built for you on Looktag. If that wasn't you, ignore this email.`,
    });
  } catch {
    const previous = rows[0];
    await sql`
      update look_claims set
        otp_hash = ${previous.otp_hash}, otp_user_id = ${previous.otp_user_id},
        otp_expires_at = ${previous.otp_expires_at}::timestamptz,
        otp_last_sent_at = ${previous.otp_last_sent_at}::timestamptz,
        otp_sent_count = otp_sent_count - 1
      where id = ${claim.id} and token_hash = ${claim.token_hash} and used_at is null and revoked_at is null
        and otp_hash = ${codeHash} and otp_user_id = ${userId}
        and otp_last_sent_at = ${previous.reserved_at}::timestamptz
    `;
    if (claim.target_email === null) {
      // Open claim: put back the address of the code that is pending again (if the rollback above applied).
      await sql`
        update look_claims set otp_email = ${previous.otp_email}
        where id = ${claim.id} and otp_email = ${to}
          and otp_hash is not distinct from ${previous.otp_hash}
          and otp_user_id is not distinct from ${previous.otp_user_id}
      `;
    }
    throw new PublicError("Could not send the verification code. Please try again.", { status: 502 });
  }
  try {
    await logEvent(sql, claim.id, "otp_sent", userId, claim.target_email === null ? claimEmailDetail(to) : "");
  } catch {
    console.error("[claim] Could not record code delivery.");
  }
  return { maskedEmail: maskEmail(to) };
}

/**
 * "Claim this look". Username gate first. A Google/Apple-verified matching
 * email claims straight away; everyone else gets a code to the target email.
 */
export async function startClaim(
  sql: Sql,
  token: unknown,
  userId: string,
  deps: { mail?: Mailer; code?: string } = {},
  input: { email?: unknown } = {},
): Promise<ClaimStep> {
  await assertUsernameReady(sql, userId);
  const claim = await readClaimByToken(sql, token);
  if (claimStatus(claim) !== "valid" || !claim) return { result: "unavailable" };
  const facts = await accountFacts(sql, userId);
  if (claim.target_email === null) return startOpenClaim(sql, token as string, userId, claim, facts, deps, input.email);
  if (!claimCodeRequired({ ...facts, targetEmail: claim.target_email })) {
    const status = await runComplete(sql, token as string, userId, facts.creatorName, null, true);
    return status === "ok" ? { result: "claimed", lookId: claim.look_id } : { result: "unavailable" };
  }
  const sent = await sendClaimCode(sql, claim, userId, deps);
  if ("locked" in sent) return { result: "code_locked" };
  return { result: "code_sent", maskedEmail: sent.maskedEmail };
}

/**
 * Open claim (no target email). A Google/Apple-verified account claims
 * straight away with its own email; everyone else enters an email and gets a
 * code there. The verified address is stored as claimed_email.
 */
async function startOpenClaim(
  sql: Sql,
  token: string,
  userId: string,
  claim: ClaimRow,
  facts: Awaited<ReturnType<typeof accountFacts>>,
  deps: { mail?: Mailer; code?: string },
  rawEmail: unknown,
): Promise<ClaimStep> {
  if (!openClaimCodeRequired(facts)) {
    const status = await runComplete(sql, token, userId, facts.creatorName, null, true, facts.email.trim().toLowerCase());
    return status === "ok" ? { result: "claimed", lookId: claim.look_id } : { result: "unavailable" };
  }
  if (rawEmail === undefined || rawEmail === null || rawEmail === "") return { result: "email_required" };
  const email = normalizeClaimEmail(rawEmail);
  if (!email) throw new PublicError("Enter a valid email address.", { status: 400 });
  const sent = await sendClaimCode(sql, claim, userId, deps, email);
  if ("locked" in sent) return { result: "code_locked" };
  return { result: "code_sent", maskedEmail: sent.maskedEmail };
}

/** Confirm the code and claim in one DB transaction (look_claim_complete). */
export async function confirmClaim(sql: Sql, token: unknown, userId: string, rawCode: unknown): Promise<ClaimStep> {
  await assertUsernameReady(sql, userId);
  const claim = await readClaimByToken(sql, token);
  if (claimStatus(claim) !== "valid" || !claim) return { result: "unavailable" };
  const code = normalizeClaimCode(rawCode);
  if (claim.target_email === null && claim.otp_email && claim.otp_user_id === userId) {
    if ((await emailUsage(sql, claim.otp_email)).failed >= CLAIM_EMAIL_MAX_ATTEMPTS) return { result: "code_locked" };
  }
  const facts = await accountFacts(sql, userId);
  const status = await runComplete(
    sql,
    token as string,
    userId,
    facts.creatorName,
    code ? hashClaimCode(claim.id, userId, code) : null,
    false,
  );
  if (status === "ok") return { result: "claimed", lookId: claim.look_id };
  if (status === "code_wrong") return { result: "code_wrong" };
  if (status === "code_expired") return { result: "code_expired" };
  if (status === "code_locked") return { result: "code_locked" };
  return { result: "unavailable" };
}

/** Resend a code for a valid link. */
export async function resendClaimCode(
  sql: Sql,
  token: unknown,
  userId: string,
  deps: { mail?: Mailer; code?: string } = {},
  input: { email?: unknown } = {},
): Promise<ClaimStep> {
  await assertUsernameReady(sql, userId);
  const claim = await readClaimByToken(sql, token);
  if (claimStatus(claim) !== "valid" || !claim) return { result: "unavailable" };
  let openEmail: string | null = null;
  if (claim.target_email === null) {
    // Open claim: resend to the address this user entered (or a newly entered one).
    openEmail = input.email ? normalizeClaimEmail(input.email) : claim.otp_user_id === userId ? claim.otp_email : null;
    if (input.email && !openEmail) throw new PublicError("Enter a valid email address.", { status: 400 });
    if (!openEmail) return { result: "email_required" };
  }
  const sent = await sendClaimCode(sql, claim, userId, deps, openEmail);
  if ("locked" in sent) return { result: "code_locked" };
  return { result: "code_sent", maskedEmail: sent.maskedEmail };
}
