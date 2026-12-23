import { FRIENDLY_ERRORS, PublicError, isPublicError } from "../../lib/errors/public-error.ts";
import type { Sql } from "../../lib/db.ts";
import { withSpan } from "../../lib/observability/instrument.ts";
import { type Look } from "../../lib/looks/types.ts";
import { lookStats } from "../../lib/looks/rank.ts";
import { fitNoteIsValid, normalizeLookTags } from "../../lib/looks/offers.ts";
import { assertLookImageSrc } from "../../lib/looks/image-src.ts";
import { parseStoredLookImages, toPublicImages } from "../../lib/looks/image-variants.ts";
import { assertUsernameReady } from "./username-gate.ts";
import { parseLook, upsertProfile, type LookRow } from "../../lib/looks/looks-shared.ts";

/**
 * Create or update a look. The web save and `/api/v1` create/upload routes
 * both call this so validation and photo storage stay in one place.
 */
export async function persistLook(sql: Sql, userId: string, incoming: Look): Promise<Look> {
  return withSpan("looktag.looks.save", async (span) => {
    // Before any photo is stored: a refused publish leaves nothing behind.
    await assertUsernameReady(sql, userId);
    const title = incoming.title.trim();
    if (!title) throw new PublicError("Give the look a name.");
    assertLookFitNotes(incoming.tags);
    assertLookImageSrc(incoming.imageSrc);
    const existing = await sql<{ user_id: string; image_variants_json: string | null; crop_json: string | null }>`
      select user_id, image_variants_json, crop_json from looks where id = ${incoming.id} limit 1
    `;
    if (existing[0] && existing[0].user_id !== userId) {
      throw new PublicError("You can only edit your own looks.", { status: 403 });
    }
    let imageSrc = assertLookImageSrc(incoming.imageSrc);
    let variantsJson = existing[0]?.image_variants_json ?? null;
    let crop = incoming.crop;
    if (imageSrc.startsWith("data:")) {
      const { persistDataUrlPhoto } = await import("../../lib/looks/photo-store.server");
      let stored: Awaited<ReturnType<typeof persistDataUrlPhoto>>;
      try {
        stored = await persistDataUrlPhoto(incoming.id, imageSrc, variantsJson, undefined, { crop: incoming.crop });
      } catch (error) {
        if (isPublicError(error)) throw error;
        span.recordException(error);
        throw new PublicError(FRIENDLY_ERRORS.photoUpload, { status: 503, cause: error });
      }
      imageSrc = stored.imageSrc;
      variantsJson = stored.variantsJson;
      crop = stored.crop;
    } else if (
      existing[0] &&
      JSON.stringify(readCrop(existing[0].crop_json)) !== JSON.stringify(incoming.crop ?? null)
    ) {
      const { persistStoredPhotoCrop } = await import("../../lib/looks/photo-store.server");
      const stored = await persistStoredPhotoCrop(incoming.id, variantsJson, incoming.crop);
      if (stored) {
        imageSrc = stored.imageSrc;
        variantsJson = stored.variantsJson;
        crop = stored.crop;
      }
    }
    const storedImages = parseStoredLookImages(variantsJson);
    const creator = incoming.creator.trim() || "Creator";
    await upsertProfile(sql, userId, creator);
    const now = Date.now();
    const look: Look = normalizeLookTags({
      ...incoming,
      imageSrc,
      crop,
      images: storedImages ? toPublicImages(storedImages) : undefined,
      userId,
      title,
      creator,
      updatedAt: now,
      createdAt: existing[0] ? incoming.createdAt : now,
    });
    const stats = lookStats(look);
    const moodsJson = JSON.stringify(look.moods ?? []);
    const tagsJson = JSON.stringify(look.tags);
    const cropJson = look.crop ? JSON.stringify(look.crop) : null;
    const collectionId = look.collectionId ?? null;
    span.setAttribute("looktag.look.pins", stats.pinCount);
    span.setAttribute("looktag.look.compared", stats.comparedCount);
    span.setAttribute("looktag.look.update", Boolean(existing[0]));
    if (collectionId) span.setAttribute("looktag.look.collection", collectionId);
    if (existing[0]) {
      await sql`
        update looks set
          title = ${look.title},
          caption = ${look.caption},
          creator_name = ${look.creator},
          image_src = ${look.imageSrc},
          image_variants_json = ${variantsJson},
          moods_json = ${moodsJson},
          tags_json = ${tagsJson},
          crop_json = ${cropJson},
          pin_count = ${stats.pinCount},
          compared_count = ${stats.comparedCount},
          retailer_count = ${stats.retailerCount},
          updated_at = ${look.updatedAt},
          collection_id = ${collectionId}
        where id = ${look.id} and user_id = ${userId}
      `;
    } else {
      await sql`
        insert into looks (
          id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json,
          pin_count, compared_count, retailer_count, published, created_at, updated_at, collection_id, crop_json
        ) values (
          ${look.id}, ${userId}, ${look.title}, ${look.caption}, ${look.creator},
          ${look.imageSrc}, ${variantsJson}, ${moodsJson}, ${tagsJson},
          ${stats.pinCount}, ${stats.comparedCount}, ${stats.retailerCount}, true,
          ${look.createdAt}, ${look.updatedAt}, ${collectionId}, ${cropJson}
        )
      `;
    }
    return look;
  });
}

/** Replace the photo on a look the caller owns. Missing is 404, someone else's look is 403. */
export async function replaceLookImage(
  sql: Sql,
  userId: string,
  id: string,
  imageSrc: string,
  crop?: Look["crop"],
): Promise<Look> {
  const rows = await sql<LookRow>`
    select id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json,
           created_at, updated_at, collection_id, crop_json, gallery_json
    from looks
    where id = ${id}
    limit 1
  `;
  const row = rows[0];
  if (!row) throw new PublicError("Not found", { status: 404 });
  if (row.user_id !== userId) throw new PublicError("You can only edit your own looks.", { status: 403 });
  const current = parseLook(row);
  return persistLook(sql, userId, { ...current, imageSrc, crop: crop ?? current.crop });
}

/** Delete a look the caller owns. Missing is 404, someone else's look is 403. */
export async function deleteOwnedLook(sql: Sql, userId: string, id: string): Promise<{ id: string }> {
  return withSpan("looktag.looks.delete", async () => {
    const rows = await sql<{ user_id: string; image_variants_json: string | null; gallery_json: string | null }>`
      select user_id, image_variants_json, gallery_json from looks where id = ${id} limit 1
    `;
    const row = rows[0];
    if (!row) throw new PublicError("Not found", { status: 404 });
    if (row.user_id !== userId) throw new PublicError("You can only delete your own looks.", { status: 403 });
    const { deleteLookPhotoSet } = await import("../../lib/looks/photo-store.server");
    await deleteLookPhotoSet(row.image_variants_json, row.gallery_json);
    await sql`delete from looks where id = ${id} and user_id = ${userId}`;
    return { id };
  });
}

function assertLookFitNotes(tags: Look["tags"] | undefined) {
  for (const tag of tags ?? []) {
    if (!fitNoteIsValid(tag.fitNote)) {
      throw new PublicError("Keep the fit note to 120 characters.");
    }
  }
}

function readCrop(raw: string | null): Look["crop"] {
  if (!raw) return undefined;
  try {
    const crop = JSON.parse(raw) as Partial<NonNullable<Look["crop"]>>;
    if (
      Number.isFinite(crop.x) &&
      Number.isFinite(crop.y) &&
      Number.isFinite(crop.w) &&
      Number.isFinite(crop.h) &&
      crop.x! >= 0 &&
      crop.y! >= 0 &&
      crop.w! > 0 &&
      crop.h! > 0 &&
      crop.x! + crop.w! <= 1 &&
      crop.y! + crop.h! <= 1
    ) {
      return { x: crop.x!, y: crop.y!, w: crop.w!, h: crop.h! };
    }
  } catch {
    return undefined;
  }
  return undefined;
}
