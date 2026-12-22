import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { PublicError } from "@/lib/errors/public-error";
import { dbSource, getPgPool, getPglite } from "@/lib/db";
import type { Sql } from "@/lib/providers/db/types";
import { storage } from "@/lib/providers/storage";
import type { ObjectStorage } from "@/lib/providers/storage/types";
import { decodeDataImage, storeLookPhoto } from "@/lib/looks/photo-store.server";
import { uploadLookImageRequestSchema } from "@/lib/looks/api-contract";
import { validateLookImage } from "@/lib/looks/image";
import { createClaim } from "@/server/services/claims-admin";
import { adminClaimUrl, parseAdminClaimInput } from "./admin-input";

type Run = <T>(text: string, values: unknown[]) => Promise<T[]>;

function sqlFor(run: Run): Sql {
  const sql = (async <T>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> => {
    let text = strings[0];
    for (let i = 0; i < values.length; i++) text += `$${i + 1}${strings[i + 1]}`;
    return run<T>(text, values);
  }) as Sql;
  sql.query = <T>(text: string, values: unknown[] = []) => run<T>(text, values);
  return sql;
}

async function transaction<T>(work: (sql: Sql) => Promise<T>): Promise<T> {
  if (dbSource === "pglite") {
    const pg = await getPglite();
    return pg.transaction(async (tx) => work(sqlFor(async <R>(text: string, values: unknown[]) =>
      (await tx.query<R>(text, values)).rows)));
  }
  const client = await getPgPool().connect();
  try {
    await client.query("begin");
    const result = await work(sqlFor(async <R>(text: string, values: unknown[]) =>
      (await client.query(text, values)).rows as R[]));
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function createAdminClaimFromForm(form: FormData) {
  if (!(form instanceof FormData)) throw new PublicError("Invalid claim request.");
  const raw = form.get("input");
  let input: ReturnType<typeof parseAdminClaimInput>;
  try {
    if (typeof raw !== "string" || raw.length > 50_000) throw new Error();
    input = parseAdminClaimInput(JSON.parse(raw));
  } catch {
    throw new PublicError("Check the claim details and try again.");
  }
  const file = form.get("photo");
  if (!(file instanceof File)) throw new PublicError("Choose a photo (JPG, PNG, or WebP).");
  const extras = form.getAll("gallery").filter((item): item is File => item instanceof File);
  if (extras.length > 5) throw new PublicError("A look can have 6 photos.");
  const prepared = [];
  for (const item of [file, ...extras]) {
    prepared.push(await prepareClaimPhoto(item));
  }
  const [hero, ...galleryFiles] = prepared;
  if (!hero) throw new PublicError("Choose a photo (JPG, PNG, or WebP).");
  const gallery = galleryFiles.map((bytes) => ({ id: randomUUID(), bytes }));
  adminClaimUrl("", process.env.APP_URL);
  const store = storage();
  const written: string[] = [];
  const trackedStore: ObjectStorage = {
    ...store,
    put: async (key, body, contentType, options) => {
      written.push(key);
      await store.put(key, body, contentType, options);
    },
    get: (key) => store.get(key),
    delete: (key) => store.delete(key),
    publicUrl: (key) => store.publicUrl(key),
  };
  try {
    const created = await transaction((sql) => createClaim(sql, { ...input, photo: hero, gallery }, {
      storePhoto: async (lookId, photo, slideId) => {
        const saved = await storeLookPhoto(lookId, photo, trackedStore, slideId ? { slideId } : undefined);
        return { imageSrc: saved.imageSrc, variantsJson: JSON.stringify(saved.stored) };
      },
    }));
    return { claimId: created.claimId, lookId: created.lookId, claimUrl: adminClaimUrl(created.token, process.env.APP_URL) };
  } catch (error) {
    await Promise.allSettled(written.map((key) => store.delete(key)));
    if (error instanceof Error && error.message === "That handle is a House. Pre-built looks are for personal creators only.") {
      throw new PublicError(error.message);
    }
    throw new PublicError("Unable to create this claim. Check the details and try again.");
  }
}

async function prepareClaimPhoto(file: File): Promise<Uint8Array> {
  try {
    validateLookImage(file);
  } catch (error) {
    throw new PublicError(error instanceof Error ? error.message : "Invalid photo.");
  }
  if (!/^image\/(?:jpeg|jpg|png|webp)$/i.test(file.type)) {
    throw new PublicError("Use a JPEG, PNG, or WebP photo.");
  }
  if (Math.ceil(file.size / 3) * 4 + file.type.length + 13 > 4_000_000) {
    throw new PublicError("That photo is too large.");
  }
  const encoded = Buffer.from(await file.arrayBuffer()).toString("base64");
  const imageSrc = `data:${file.type};base64,${encoded}`;
  if (!uploadLookImageRequestSchema.safeParse({ imageSrc }).success) throw new PublicError("Invalid photo.");
  const bytes = decodeDataImage(imageSrc);
  try {
    const metadata = await sharp(bytes, { failOn: "none" }).metadata();
    if (!["jpeg", "png", "webp"].includes(metadata.format ?? "")) throw new Error();
  } catch {
    throw new PublicError("Use a JPEG, PNG, or WebP photo.");
  }
  return bytes;
}
