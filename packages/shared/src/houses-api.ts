import { z } from "zod";
import { lookResponseSchema } from "./looks-api.ts";

export const houseIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/);

export const listHousesResponseSchema = z.array(
  z.object({
    id: houseIdSchema,
    name: z.string(),
    handle: z.string(),
    bio: z.string(),
    city: z.string(),
    moods: z.array(z.string()),
    scouted: z.boolean(),
    status: z.literal("approved"),
    ownerUserId: z.string().optional(),
    createdAt: z.number(),
    website: z.string().optional(),
    coverSrc: z.string().optional(),
  }),
);

export const getHouseRequestSchema = z.object({ id: houseIdSchema });

const fashionCollectionSchema = z.object({
  id: z.string(),
  labelId: houseIdSchema,
  name: z.string(),
  slug: z.string(),
  caption: z.string(),
  season: z.string(),
  moods: z.array(z.string()),
  sortOrder: z.number(),
  createdAt: z.number(),
});

const fashionStyleSchema = z.object({
  id: z.string(),
  labelId: houseIdSchema,
  collectionId: z.string(),
  collectionSlug: z.string().optional(),
  name: z.string(),
  description: z.string(),
  imageSrc: z.string(),
  images: z.array(z.string()).optional(),
  sortOrder: z.number(),
});

export const getHouseResponseSchema = z.object({
  label: listHousesResponseSchema.element,
  looks: z.number(),
  pins: z.number(),
  compared: z.number(),
  collectionCount: z.number(),
  score: z.number(),
  collection: z.array(lookResponseSchema),
  collections: z.array(
    z.object({
      collection: fashionCollectionSchema,
      looks: z.array(lookResponseSchema),
    }),
  ),
  lines: z.array(fashionCollectionSchema),
  styles: z.array(fashionStyleSchema),
});

export const housesApiErrorSchema = z.object({ error: z.string() });
