import { randomUUID } from "node:crypto";
import { PublicError } from "../../lib/errors/public-error.ts";
import type { Sql } from "../../lib/db.ts";
import type { ObjectStorage } from "../../lib/providers/storage/types.ts";
import { assembleGallery, isSlideId, parseGalleryJson, type StoredGallerySlide } from "../../lib/looks/gallery.ts";
import { parseStoredLookImages } from "../../lib/looks/image-variants.ts";
import { lookStats } from "../../lib/looks/rank.ts";
import type { Look } from "../../lib/looks/types.ts";
import { parseLook, type LookRow } from "../../lib/looks/looks-shared.ts";

const ROW = `id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json,
  created_at, updated_at, collection_id, crop_json, credit_text, gallery_json`;

export type GalleryWriteSlide = { id?: string; imageSrc?: string; crop?: Look["crop"] };

export type GalleryWrite = {
  slides: GalleryWriteSlide[];
  heroSlideId?: string;
  pins?: "move" | "clear";
};

/**
 * Replace slides 2–6, optionally promoting one of them to the cover.
 * One new data URL per call. Cover swap does not re-encode.
 */
export async function replaceLookGallery(
  sql: Sql,
  userId: string,
  id: string,
  body: GalleryWrite,
  opts?: { isAdmin?: boolean; store?: ObjectStorage },
): Promise<Look> {
  const loaded = await sql.query<LookRow>(
    `select ${ROW} from looks where id = $1 limit 1`,
    [id],
  );
  const row = loaded[0];
  if (!row) throw new PublicError("Not found", { status: 404 });
  if (row.user_id !== userId && !opts?.isAdmin) {
    throw new PublicError("You can only edit your own looks.", { status: 403 });
  }
  const dataCount = body.slides.filter((slide) => slide.imageSrc?.startsWith("data:")).length;
  if (dataCount > 1) throw new PublicError("Upload one photo at a time.");
  const current = parseGalleryJson(row.gallery_json);
  const { persistDataUrlPhoto, deleteStoredLookImages } = await import("../../lib/looks/photo-store.server");
  const store = opts?.store;
  const requested: Array<{ id?: string; stored?: StoredGallerySlide }> = [];
  for (const slide of body.slides) {
    if (slide.imageSrc?.startsWith("data:")) {
      const slideId = slide.id && isSlideId(slide.id) ? slide.id : randomUUID();
      if (!isSlideId(slideId)) throw new PublicError("Invalid photo.");
      const previous = current.find((item) => item.id === slideId);
      const saved = await persistDataUrlPhoto(
        id,
        slide.imageSrc,
        previous?.variants ? JSON.stringify(previous.variants) : null,
        store,
        { crop: slide.crop, slideId },
      );
      requested.push({
        stored: {
          id: slideId,
          imageSrc: saved.imageSrc,
          variants: JSON.parse(saved.variantsJson) as StoredGallerySlide["variants"],
          crop: saved.crop,
        },
      });
      continue;
    }
    if (!slide.id) throw new PublicError("Each photo needs an id or an image.");
    requested.push({ id: slide.id });
  }
  const look = parseLook(row);
  let assembled;
  try {
    assembled = assembleGallery({
      current,
      requested,
      hero: {
        imageSrc: row.image_src,
        variants: parseStoredLookImages(row.image_variants_json),
        crop: look.crop,
      },
      heroSlideId: body.heroSlideId,
      pins: body.pins,
      pinCount: look.tags.length,
    });
  } catch (error) {
    for (const slide of requested) {
      if (slide.stored?.variants) await deleteStoredLookImages(slide.stored.variants, store);
    }
    throw error;
  }
  const tags = assembled.clearPins ? [] : look.tags;
  const stats = lookStats({ ...look, tags });
  const now = Date.now();
  const galleryJson = assembled.slides.length ? JSON.stringify(assembled.slides) : null;
  const variantsJson = assembled.hero.variants ? JSON.stringify(assembled.hero.variants) : null;
  const cropJson = assembled.hero.crop ? JSON.stringify(assembled.hero.crop) : null;
  const tagsJson = JSON.stringify(tags);
  await sql.query(
    `update looks set
       image_src = $2,
       image_variants_json = $3,
       crop_json = $4,
       gallery_json = $5,
       tags_json = $6,
       pin_count = $7,
       compared_count = $8,
       retailer_count = $9,
       updated_at = $10
     where id = $1`,
    [
      id,
      assembled.hero.imageSrc,
      variantsJson,
      cropJson,
      galleryJson,
      tagsJson,
      stats.pinCount,
      stats.comparedCount,
      stats.retailerCount,
      now,
    ],
  );
  const replaced = assembled.slides.flatMap((slide) => {
    const prev = current.find((item) => item.id === slide.id);
    if (!prev?.variants) return [];
    if (prev.variants.prefix === slide.variants?.prefix) return [];
    return [prev];
  });
  for (const slide of [...assembled.removed, ...replaced]) {
    await deleteStoredLookImages(slide.variants, store);
  }
  const fresh = await sql.query<LookRow>(`select ${ROW} from looks where id = $1 limit 1`, [id]);
  if (!fresh[0]) throw new PublicError("Not found", { status: 404 });
  return parseLook(fresh[0]);
}
