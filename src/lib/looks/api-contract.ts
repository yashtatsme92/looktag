/**
 * GET /api/v1/looks contracts, re-exported from `@looktag/shared`.
 *
 * No `limit` and no `cursor`: response is the legacy array of every public look.
 * `limit` and/or `cursor`: response is `{ items, nextCursor }`.
 * `limit` is an integer from 1 to 50 and defaults to 24 only for a paged request.
 */
export {
  createLookRequestSchema,
  deleteLookResponseSchema,
  getLookRequestSchema,
  getLookResponseSchema,
  LOOKS_PAGE_LIMIT_DEFAULT,
  listLooksPageResponseSchema,
  listLooksRequestSchema,
  listLooksResponseSchema,
  lookIdSchema,
  lookImagesSchema,
  lookGallerySlideSchema,
  lookResponseSchema,
  echoLookCardSchema,
  echoResponseSchema,
  looksApiErrorSchema,
  looksListIsPaged,
  looksPageLimit,
  putLookGalleryRequestSchema,
  uploadLookImageRequestSchema,
} from "@looktag/shared/looks-api";