import { z } from "zod";
import { createLookRequestSchema, lookIdSchema } from "../looks/api-contract.ts";
import { PublicError } from "../errors/public-error.ts";

const httpUrl = z.string().trim().max(2048).url().refine((value) => {
  const protocol = new URL(value).protocol;
  return protocol === "http:" || protocol === "https:";
});

export const adminClaimInputSchema = z.object({
  title: createLookRequestSchema.shape.title,
  caption: createLookRequestSchema.shape.caption,
  moods: createLookRequestSchema.shape.moods,
  handle: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
  open: z.boolean().optional(),
  sourceUrl: httpUrl,
  credit: z.string().max(400).optional(),
  consentNote: z.string().max(4000).optional(),
  pieces: z.array(z.object({
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
    name: z.string().trim().min(1).max(160),
    url: httpUrl,
    brand: z.string().max(160).optional(),
    price: z.string().max(80).optional(),
    currency: z.string().max(16).optional(),
    retailerId: z.string().max(128).optional(),
  })).min(1).max(100),
}).refine((value) => Boolean(value.open) !== Boolean(value.email), {
  message: "Give a creator email, or choose an open claim (not both).",
});

export type AdminClaimInput = z.input<typeof adminClaimInputSchema>;

export function parseAdminClaimInput(raw: unknown) {
  const result = adminClaimInputSchema.safeParse(raw);
  if (!result.success) throw new PublicError("Check the claim details and try again.");
  return result.data;
}

export function parseAdminClaimId(raw: unknown): string {
  const result = z.object({ claimId: lookIdSchema }).safeParse(raw);
  if (!result.success) throw new PublicError("Invalid claim ID.");
  return result.data.claimId;
}

export function parseCleanupInput(raw: unknown): { apply: boolean } {
  const result = z.object({ apply: z.boolean().optional() }).strict().safeParse(raw);
  if (!result.success) throw new PublicError("Invalid cleanup request.");
  return { apply: result.data.apply === true };
}

export function adminClaimUrl(token: string, appUrl: string | undefined): string {
  const base = new URL(appUrl?.trim() || "https://thelooktag.com");
  if (base.protocol !== "http:" && base.protocol !== "https:") throw new Error("APP_URL must use HTTP or HTTPS");
  return new URL(`/preview/${encodeURIComponent(token)}`, base).toString();
}

export function adminProfileUrl(token: string, appUrl: string | undefined): string {
  const base = new URL(appUrl?.trim() || "https://thelooktag.com");
  if (base.protocol !== "http:" && base.protocol !== "https:") throw new Error("APP_URL must use HTTP or HTTPS");
  return new URL(`/preview/profile/${encodeURIComponent(token)}`, base).toString();
}

export function parseProfileLinkInput(raw: unknown): { claimIds: string[] } {
  const result = z.object({
    claimIds: z.array(lookIdSchema).min(2).max(5),
  }).strict().safeParse(raw);
  if (!result.success) throw new PublicError("A profile link needs 2 to 5 claims.");
  return { claimIds: [...new Set(result.data.claimIds)] };
}
