import { z } from "zod";
import { lookIdSchema } from "./looks-api.ts";

/** Creator and house ids share the look id shape. */
export const accountIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/);

export const GUEST_MERGE_LIMIT = 500;

const createdAtSchema = z.string().datetime();

export const saveItemSchema = z.object({
  lookId: lookIdSchema,
  createdAt: createdAtSchema,
});

export const listSavesResponseSchema = z.object({
  saves: z.array(saveItemSchema),
});

export const putSaveResponseSchema = z.object({
  lookId: lookIdSchema,
  saved: z.literal(true),
  createdAt: createdAtSchema,
});

export const deleteSaveResponseSchema = z.object({
  lookId: lookIdSchema,
  saved: z.literal(false),
});

export const creatorFollowSchema = z.object({
  userId: accountIdSchema,
  createdAt: createdAtSchema,
});

export const houseFollowSchema = z.object({
  labelId: accountIdSchema,
  createdAt: createdAtSchema,
});

export const listFollowsResponseSchema = z.object({
  creators: z.array(creatorFollowSchema),
  houses: z.array(houseFollowSchema),
});

export const putCreatorFollowResponseSchema = z.object({
  userId: accountIdSchema,
  following: z.literal(true),
  createdAt: createdAtSchema,
});

export const deleteCreatorFollowResponseSchema = z.object({
  userId: accountIdSchema,
  following: z.literal(false),
});

export const putHouseFollowResponseSchema = z.object({
  labelId: accountIdSchema,
  following: z.literal(true),
  createdAt: createdAtSchema,
});

export const deleteHouseFollowResponseSchema = z.object({
  labelId: accountIdSchema,
  following: z.literal(false),
});

export const mergeGuestRequestSchema = z.object({
  saves: z.array(lookIdSchema).max(GUEST_MERGE_LIMIT).default([]),
  creators: z.array(accountIdSchema).max(GUEST_MERGE_LIMIT).default([]),
  houses: z.array(accountIdSchema).max(GUEST_MERGE_LIMIT).default([]),
});

export const mergeGuestResponseSchema = z.object({
  saves: z.array(lookIdSchema),
  creators: z.array(accountIdSchema),
  houses: z.array(accountIdSchema),
});

export const accountApiErrorSchema = z.object({ error: z.string() });

export const setSaveInputSchema = z.object({
  lookId: lookIdSchema,
  saved: z.boolean(),
});

export const setCreatorFollowInputSchema = z.object({
  userId: accountIdSchema,
  following: z.boolean(),
});

export const setHouseFollowInputSchema = z.object({
  labelId: accountIdSchema,
  following: z.boolean(),
});

/** GET /api/v1/me. Same fields the route returns today. */
export const meUserSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  emailVerified: z.boolean(),
});

export const meResponseSchema = z.object({
  user: meUserSchema,
  /** Public username, or null while the account has none. Absent on older servers. */
  username: z.string().nullable().optional(),
  /** True for a brand-new Google / Apple / X / native account that must pick a username first. */
  needsUsername: z.boolean().optional(),
});

/** POST /api/v1/me/username: the one-time pick-a-username step (native). */
export const setUsernameRequestSchema = z.object({ username: z.string().min(1).max(40) });
export const setUsernameResponseSchema = z.object({ username: z.string() });

/** DELETE /api/v1/me: the signed-in account is gone. */
export const deleteMeResponseSchema = z.object({ deleted: z.literal(true) });
