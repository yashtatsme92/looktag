import { z } from "zod";

export const lookIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/);

export const listLooksRequestSchema = z.object({
  /**
   * Page size when the caller opts into pagination. Integer 1..50.
   * Omitted together with `cursor`, the route ignores this and returns the
   * legacy array. Omitted while `cursor` is set, the page size is 24.
   */
  limit: z.coerce.number().int().min(1).max(50).optional(),
  /** Opaque keyset cursor from a previous paged response. */
  cursor: z.string().min(1).max(2048).optional(),
});
export const getLookRequestSchema = z.object({ id: lookIdSchema });

const productOfferSchema = z.object({
  id: z.string(),
  url: z.string(),
  price: z.string(),
  currency: z.string(),
  retailerId: z.string(),
  imageUrl: z.string().optional(),
});

const productTagSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  name: z.string(),
  brand: z.string(),
  price: z.string(),
  currency: z.string(),
  url: z.string(),
  retailerId: z.string(),
  offers: z.array(productOfferSchema).optional(),
  wornUrl: z.string().optional(),
  wornRetailerId: z.string().optional(),
  styleId: z.string().optional(),
  /**
   * Optional fit / sizing note. Trimmed; blank becomes omitted.
   * Longer than 120 characters after trim is rejected.
   */
  fitNote: z
    .union([z.string(), z.null()])
    .optional()
    .transform((value) => {
      if (value == null) return undefined;
      const trimmed = value.trim();
      return trimmed ? trimmed : undefined;
    })
    .refine((value) => value === undefined || value.length <= 120, {
      message: "Fit note must be 120 characters or fewer.",
    }),
});

export const lookImagesSchema = z.object({
  thumb: z.string(),
  feed: z.string(),
  card: z.string(),
  detail: z.string(),
  jpeg: z.object({
    thumb: z.string(),
    feed: z.string(),
    card: z.string(),
    detail: z.string(),
  }),
  avif: z
    .object({
      thumb: z.string(),
      feed: z.string(),
      card: z.string(),
      detail: z.string(),
    })
    .optional(),
  width: z.number(),
  height: z.number(),
  srcWidth: z.object({
    thumb: z.number(),
    feed: z.number(),
    card: z.number(),
    detail: z.number(),
  }),
  original: z.string().optional(),
});

export const lookGallerySlideSchema = z.object({
  id: z.string().min(1).max(80),
  imageSrc: z.string().min(1),
  images: lookImagesSchema.optional(),
  crop: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).optional(),
});

export const lookResponseSchema = z.object({
  id: lookIdSchema,
  userId: z.string(),
  title: z.string(),
  caption: z.string(),
  creator: z.string(),
  creatorHandle: z.string().optional(),
  imageSrc: z.string(),
  images: lookImagesSchema.optional(),
  crop: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
  tags: z.array(productTagSchema),
  moods: z.array(z.string()).optional(),
  collectionId: z.string().optional(),
  creditText: z.string().optional(),
  /** Slides 2–6. Omitted when the look has only its cover photo. */
  gallery: z.array(lookGallerySlideSchema).max(5).optional(),
});

export const listLooksResponseSchema = z.array(lookResponseSchema);
export const getLookResponseSchema = lookResponseSchema;
export const looksApiErrorSchema = z.object({ error: z.string() });

/** Echo cards never include pins or prices. */
export const echoLookCardSchema = lookResponseSchema.omit({ tags: true });

export const echoSignalSchema = z.object({
  kind: z.string(),
  weight: z.number(),
  label: z.string(),
});

export const echoMatchSchema = z.object({
  look: echoLookCardSchema,
  score: z.number(),
  why: z.string(),
  signals: z.array(echoSignalSchema),
});

/** GET /api/v1/looks/$id/echo */
export const echoResponseSchema = z.object({
  source: echoLookCardSchema,
  matches: z.array(echoMatchSchema),
  isSparse: z.boolean(),
  isEmpty: z.boolean(),
  version: z.literal("echo-v1"),
});

/**
 * GET /api/v1/looks.
 *
 * No `limit` and no `cursor`: the body is `listLooksResponseSchema`, a plain
 * array of every public look, the same response as before pagination existed.
 * `limit` or `cursor` present: the body is `listLooksPageResponseSchema`
 * (`items` plus `nextCursor`). `limit` defaults to 24 only in that paged mode.
 */
export const LOOKS_PAGE_LIMIT_DEFAULT = 24;

export const listLooksPageResponseSchema = z.object({
  items: z.array(lookResponseSchema),
  nextCursor: z.string().nullable(),
});

export function looksListIsPaged(query: { limit?: number; cursor?: string }): boolean {
  return query.limit !== undefined || query.cursor !== undefined;
}

export function looksPageLimit(query: { limit?: number }): number {
  return query.limit ?? LOOKS_PAGE_LIMIT_DEFAULT;
}

const lookCropSchema = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
});

export const createLookRequestSchema = z.object({
  id: lookIdSchema.optional(),
  title: z.string().trim().min(1).max(160),
  caption: z.string().max(4000).optional(),
  creator: z.string().trim().max(80).optional(),
  imageSrc: z.string().min(1).max(4_000_000),
  tags: z.array(productTagSchema).optional(),
  moods: z.array(z.string().max(40)).max(12).optional(),
  collectionId: z.string().max(128).optional(),
  crop: lookCropSchema.optional(),
});

export const uploadLookImageRequestSchema = z.object({
  imageSrc: z.string().min(1).max(4_000_000),
  crop: lookCropSchema.optional(),
});

const gallerySlideRequestSchema = z
  .object({
    id: z.string().min(1).max(80).optional(),
    imageSrc: z.string().min(1).max(4_000_000).optional(),
    crop: lookCropSchema.optional(),
  })
  .refine((slide) => Boolean(slide.id) || Boolean(slide.imageSrc), {
    message: "Each photo needs an id or an image.",
  });

/** PUT /api/v1/looks/$id/gallery. At most one new data URL per request. */
export const putLookGalleryRequestSchema = z.object({
  slides: z.array(gallerySlideRequestSchema).max(5),
  heroSlideId: z.string().min(1).max(80).optional(),
  pins: z.enum(["move", "clear"]).optional(),
});

export const deleteLookResponseSchema = z.object({ id: lookIdSchema });
