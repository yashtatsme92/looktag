/**
 * Admin side of pre-built creator looks, used by scripts/claim-create.mjs.
 * Personal creators only: a handle that belongs to a House is refused.
 */
import { randomUUID } from "node:crypto";
import type { Sql } from "../../lib/providers/db/types.ts";
import { lookStats } from "../../lib/looks/rank.ts";
import { normalizeLookTags } from "../../lib/looks/offers.ts";
import type { Look, ProductTag } from "../../lib/looks/types.ts";
import { parseStoredLookImages } from "../../lib/looks/image-variants.ts";
import {
  CLAIM_CLEANUP_AFTER_MS,
  CLAIM_PLACEHOLDER_USER_ID,
  CLAIM_TTL_MS,
  claimStatus,
  hashClaimToken,
  isValidEmail,
  newClaimToken,
} from "../../lib/claims/model.ts";

export type CreateClaimInput = {
  photo: Uint8Array;
  title: string;
  caption?: string;
  pieces: Array<Partial<ProductTag> & { x: number; y: number; name: string; url: string }>;
  moods?: string[];
  handle: string;
  /** Omit (with open: true) for an open claim. */
  email?: string | null;
  open?: boolean;
  sourceUrl: string;
  credit?: string;
  consentNote?: string;
  /** Already-encoded extra slides, max 5. */
  gallery?: Array<{ id: string; bytes: Uint8Array }>;
};

export type StorePhoto = (
  lookId: string,
  bytes: Uint8Array,
  slideId?: string,
) => Promise<{ imageSrc: string; variantsJson: string }>;
export type DeletePhotos = (variantsJson: string | null, galleryJson?: string | null) => Promise<void>;

function cleanHandle(raw: string): string {
  return raw.trim().replace(/^@/, "").toLowerCase();
}

async function audit(sql: Sql, claimId: string, event: string, detail = "") {
  await sql`insert into look_claim_events (claim_id, event, actor, detail) values (${claimId}, ${event}, 'admin', ${detail})`;
}

export async function createClaim(sql: Sql, input: CreateClaimInput, deps: { storePhoto: StorePhoto; now?: number }) {
  const handle = cleanHandle(input.handle);
  const rawEmail = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!handle) throw new Error("--handle is required");
  if (input.open && rawEmail) throw new Error("--open and --email can't be used together");
  const email: string | null = input.open ? null : rawEmail;
  if (email !== null && !isValidEmail(email)) throw new Error("--email must be an email address (or use --open)");
  if (!input.title.trim()) throw new Error("--title is required");
  if (!/^https?:\/\//i.test(input.sourceUrl.trim())) throw new Error("--source must be the public post URL");
  if (!input.pieces.length) throw new Error("add at least one piece");
  const house = await sql<{ id: string }>`select id from fashion_labels where lower(handle) = ${handle} limit 1`;
  if (house[0]) throw new Error("That handle is a House. Pre-built looks are for personal creators only.");

  const now = deps.now ?? Date.now();
  const lookId = randomUUID();
  const stored = await deps.storePhoto(lookId, input.photo);
  const slides = [];
  for (const extra of (input.gallery ?? []).slice(0, 5)) {
    const saved = await deps.storePhoto(lookId, extra.bytes, extra.id);
    slides.push({
      id: extra.id,
      imageSrc: saved.imageSrc,
      variants: JSON.parse(saved.variantsJson) as unknown,
    });
  }
  const galleryJson = slides.length ? JSON.stringify(slides) : null;
  const look: Look = normalizeLookTags({
    id: lookId,
    userId: CLAIM_PLACEHOLDER_USER_ID,
    title: input.title.trim(),
    caption: input.caption?.trim() ?? "",
    creator: handle,
    imageSrc: stored.imageSrc,
    createdAt: now,
    updatedAt: now,
    moods: input.moods ?? [],
    tags: input.pieces.map((piece) => ({
      id: randomUUID(),
      x: piece.x,
      y: piece.y,
      name: piece.name,
      brand: piece.brand ?? "",
      price: piece.price ?? "",
      currency: piece.currency ?? "EUR",
      url: piece.url,
      retailerId: piece.retailerId ?? "",
    })),
  });
  const stats = lookStats(look);
  await sql.query(
    `insert into looks (id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json,
       pin_count, compared_count, retailer_count, published, created_at, updated_at, gallery_json)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,false,$13,$13,$14)`,
    [
      lookId, CLAIM_PLACEHOLDER_USER_ID, look.title, look.caption, look.creator, look.imageSrc, stored.variantsJson,
      JSON.stringify(look.moods ?? []), JSON.stringify(look.tags), stats.pinCount, stats.comparedCount, stats.retailerCount, now,
      galleryJson,
    ],
  );
  const token = newClaimToken();
  const claimId = randomUUID();
  const credit = input.credit?.trim() || `Photo: @${handle}`;
  await sql`
    insert into look_claims (id, look_id, token_hash, target_email, target_handle, source_url, credit_text, consent_note, expires_at)
    values (${claimId}, ${lookId}, ${hashClaimToken(token)}, ${email}, ${handle}, ${input.sourceUrl.trim()}, ${credit},
            ${input.consentNote?.trim() ?? ""}, ${new Date(now + CLAIM_TTL_MS).toISOString()})
  `;
  await audit(sql, claimId, "create");
  return { claimId, lookId, token };
}

export async function revokeClaim(sql: Sql, claimId: string) {
  const rows = await sql<{ id: string }>`
    update look_claims set revoked_at = now(), otp_hash = null where id = ${claimId} and used_at is null and revoked_at is null returning id
  `;
  if (!rows[0]) throw new Error("No open claim with that id (already used, revoked or unknown).");
  await audit(sql, claimId, "revoke");
}

/** New token and a fresh 14 days on the same claim. The old link stops working. */
export async function reissueClaim(sql: Sql, claimId: string, now = Date.now()) {
  const token = newClaimToken();
  const rows = await sql<{ id: string }>`
    update look_claims set token_hash = ${hashClaimToken(token)}, expires_at = ${new Date(now + CLAIM_TTL_MS).toISOString()},
      revoked_at = null, otp_hash = null, otp_user_id = null, otp_email = null, otp_expires_at = null, otp_attempts = 0, otp_sent_count = 0, otp_last_sent_at = null
    where id = ${claimId} and used_at is null and cleanup_started_at is null
      and exists (select 1 from looks where id = look_claims.look_id and user_id = ${CLAIM_PLACEHOLDER_USER_ID})
    returning id
  `;
  if (!rows[0]) throw new Error("No unclaimed claim with that id.");
  await audit(sql, claimId, "reissue");
  return { token };
}

export async function listClaims(sql: Sql, now = Date.now()) {
  const rows = await sql<{
    id: string; look_id: string; target_handle: string; target_email: string | null; expires_at: Date | string;
    used_at: Date | string | null; revoked_at: Date | string | null; used_by: string | null; created_at: Date | string;
  }>`
    select id, look_id, target_handle, target_email, expires_at, used_at, revoked_at, used_by, created_at
    from look_claims order by created_at desc
  `;
  return rows.map((row) => ({ ...row, status: claimStatus(row, now) }));
}

/**
 * Unclaimed looks whose link expired 30+ days ago: delete the look and its
 * photos. Dry run unless apply is true.
 */
export async function cleanupClaims(sql: Sql, opts: { apply: boolean; deletePhotos: DeletePhotos; now?: number }) {
  const cutoff = new Date((opts.now ?? Date.now()) - CLAIM_CLEANUP_AFTER_MS).toISOString();
  const rows = await sql<{ id: string; look_id: string; image_variants_json: string | null; gallery_json: string | null }>`
    select c.id, c.look_id, l.image_variants_json, l.gallery_json
    from look_claims c join looks l on l.id = c.look_id and l.user_id = ${CLAIM_PLACEHOLDER_USER_ID}
    where c.used_at is null and c.expires_at <= ${cutoff}
  `;
  const completed: Array<{ claimId: string; lookId: string }> = [];
  if (opts.apply) {
    for (const row of rows) {
      // Recheck under the claim-row update lock. Reissue either wins first and
      // refreshes the deadline, or sees cleanup_started_at and must fail.
      const locked = await sql<{ id: string; look_id: string; image_variants_json: string | null; gallery_json: string | null }>`
        update look_claims c set cleanup_started_at = coalesce(c.cleanup_started_at, now())
        from looks l
        where c.id = ${row.id} and c.look_id = l.id and l.user_id = ${CLAIM_PLACEHOLDER_USER_ID}
          and c.used_at is null and c.expires_at <= ${cutoff}
        returning c.id, c.look_id, l.image_variants_json, l.gallery_json
      `;
      if (!locked[0]) continue;
      await opts.deletePhotos(locked[0].image_variants_json, locked[0].gallery_json);
      const deleted = await sql<{ id: string }>`delete from looks where id = ${row.look_id} and user_id = ${CLAIM_PLACEHOLDER_USER_ID} returning id`;
      if (deleted[0]) {
        await audit(sql, row.id, "cleanup");
        completed.push({ claimId: row.id, lookId: row.look_id });
      }
    }
  }
  return { apply: opts.apply, looks: opts.apply ? completed : rows.map((row) => ({ claimId: row.id, lookId: row.look_id })) };
}

export { parseStoredLookImages };
