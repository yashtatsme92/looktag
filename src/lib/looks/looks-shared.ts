import { PublicError } from "../errors/public-error.ts";
import { ADMIN_USER_ID, isAdminEmail } from "@/lib/admin/access";
import { type Sql } from "@/lib/db";
import { makeHandle, parseHandle } from "./handle";
import { isLabelUserId } from "../labels/model.ts";
import { EDITORIAL_USER_ID, type Look, type ProductTag } from "./types";
import { ensureSeededCreators } from "./seed-creators.ts";
import { lookStats, rankScore, type RankWeights } from "./rank";
import { normalizeLookTags } from "./offers";
import type { CropRect } from "./crop";
import { SEED_LOOKS } from "./seed";
import { parseStoredLookImages, toPublicImages } from "./image-variants";
import { parseGalleryJson, toPublicGallery } from "./gallery";
import { recordRepoSeedLedger } from "./seed-ledger";
import { ensureFashionLabels } from "@/lib/labels/api";
import { uniqueBy } from "@/lib/db/batch";
import { creatorCounts } from "../../server/services/follows.ts";

export type CreatorProfile = {
  userId: string;
  displayName: string;
  handle: string;
  city: string;
  bio: string;
  linkUrl: string;
  instagramHandle: string;
  looks: number;
  lookCount: number;
  followerCount: number;
  pins: number;
  compared: number;
  score: number;
  scouted?: boolean;
  isLabel?: boolean;
};

export type AccountDetails = {
  name: string;
  email: string;
  handle: string;
  city: string;
  bio: string;
  linkUrl: string;
  instagramHandle: string;
  publishedLookCount: number;
  hasPassword: boolean;
  emailLocked: boolean;
};

export type LookRow = {
  id: string;
  user_id: string;
  title: string;
  caption: string;
  creator_name: string;
  creator_handle?: string | null;
  image_src: string;
  image_variants_json?: string | null;
  moods_json: string;
  tags_json: string;
  created_at: number;
  updated_at: number;
  collection_id?: string | null;
  crop_json?: string | null;
  credit_text?: string | null;
  gallery_json?: string | null;
};

const LOOK_INSERT_COLUMNS =
  "id, user_id, title, caption, creator_name, image_src, moods_json, tags_json, " +
  "pin_count, compared_count, retailer_count, published, created_at, updated_at, collection_id, crop_json";

export function parseLook(row: LookRow): Look {
  let tags: ProductTag[] = [];
  let moods: string[] = [];
  try {
    const parsed = JSON.parse(row.tags_json) as unknown;
    if (Array.isArray(parsed)) tags = parsed as ProductTag[];
  } catch {
    tags = [];
  }
  try {
    const parsed = JSON.parse(row.moods_json) as unknown;
    if (Array.isArray(parsed)) moods = parsed as string[];
  } catch {
    moods = [];
  }
  let crop: CropRect | undefined;
  try {
    const parsed = JSON.parse(row.crop_json ?? "null") as Partial<CropRect> | null;
    if (
      parsed &&
      Number.isFinite(parsed.x) &&
      Number.isFinite(parsed.y) &&
      Number.isFinite(parsed.w) &&
      Number.isFinite(parsed.h) &&
      parsed.x! >= 0 &&
      parsed.y! >= 0 &&
      parsed.w! > 0 &&
      parsed.h! > 0 &&
      parsed.x! + parsed.w! <= 1 &&
      parsed.y! + parsed.h! <= 1
    ) {
      crop = { x: parsed.x!, y: parsed.y!, w: parsed.w!, h: parsed.h! };
    }
  } catch {
    crop = undefined;
  }
  const storedImages = parseStoredLookImages(row.image_variants_json);
  const gallery = toPublicGallery(parseGalleryJson(row.gallery_json));
  return normalizeLookTags({
    id: row.id,
    userId: row.user_id,
    title: row.title,
    caption: row.caption,
    creator: row.creator_name,
    // House looks link to the House page, not /<handle> (Houses have no creator profile).
    creatorHandle: row.creator_handle && !isLabelUserId(row.user_id) ? row.creator_handle : undefined,
    imageSrc: row.image_src,
    images: storedImages ? toPublicImages(storedImages) : undefined,
    crop,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    tags,
    moods,
    collectionId: row.collection_id ? String(row.collection_id) : undefined,
    creditText: row.credit_text ?? undefined,
    ...(gallery.length ? { gallery } : {}),
  });
}

export async function insertLookRow(sql: Sql, look: Look, userId: string) {
  const stats = lookStats(look);
  await sql.query(
    `insert into looks (${LOOK_INSERT_COLUMNS})
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true, $12, $13, $14, $15)
     on conflict (id) do nothing`,
    [
      look.id,
      userId,
      look.title.trim(),
      look.caption,
      look.creator.trim() || "Creator",
      look.imageSrc,
      JSON.stringify(look.moods ?? []),
      JSON.stringify(look.tags),
      stats.pinCount,
      stats.comparedCount,
      stats.retailerCount,
      look.createdAt,
      look.updatedAt,
      look.collectionId ?? null,
      look.crop ? JSON.stringify(look.crop) : null,
    ],
  );
}

const editorialLooksSeeded = new WeakSet<Sql>();
const editorialSeedPromises = new WeakMap<Sql, Promise<void>>();

const EDITORIAL_CASTS = [
  "text",
  "text",
  "text",
  "text",
  "text",
  "text",
  "text",
  "text",
  "integer",
  "integer",
  "integer",
  "bigint",
  "bigint",
  "text",
  "text",
] as const;

async function insertEditorialSeed(sql: Sql, looks: readonly Look[]) {
  const unique = uniqueBy(looks, (look) => look.id);
  if (unique.length === 0) return;
  const params: unknown[] = [];
  const tuples = unique.map((look) => {
    const stats = lookStats(look);
    const values = [
      look.id,
      look.userId || EDITORIAL_USER_ID,
      look.title.trim(),
      look.caption,
      look.creator.trim() || "Creator",
      look.imageSrc,
      JSON.stringify(look.moods ?? []),
      JSON.stringify(look.tags),
      stats.pinCount,
      stats.comparedCount,
      stats.retailerCount,
      look.createdAt,
      look.updatedAt,
      look.collectionId ?? null,
      look.crop ? JSON.stringify(look.crop) : null,
    ];
    const cells = values.map((value, column) => {
      params.push(value);
      return `$${params.length}::${EDITORIAL_CASTS[column]}`;
    });
    return `(${cells.join(", ")})`;
  });
  await sql.query(
    `with input(
      id, user_id, title, caption, creator_name, image_src, moods_json, tags_json,
      pin_count, compared_count, retailer_count, created_at, updated_at, collection_id, crop_json
    ) as (
      values ${tuples.join(", ")}
    ),
    new_seed as (
      insert into seeded_items (kind, id)
      select 'editorial_look', id from input
      on conflict (kind, id) do nothing
      returning id
    )
    insert into looks (${LOOK_INSERT_COLUMNS})
    select
      input.id, input.user_id, input.title, input.caption, input.creator_name, input.image_src,
      input.moods_json, input.tags_json, input.pin_count, input.compared_count, input.retailer_count,
      true, input.created_at, input.updated_at, input.collection_id, input.crop_json
    from input
    inner join new_seed on new_seed.id = input.id
    on conflict (id) do nothing`,
    params,
  );
}

export async function ensureEditorialLooks(sql: Sql) {
  if (editorialLooksSeeded.has(sql)) return;
  let promise = editorialSeedPromises.get(sql);
  if (!promise) {
    promise = insertEditorialSeed(sql, SEED_LOOKS);
    editorialSeedPromises.set(sql, promise);
  }
  try {
    await promise;
    editorialLooksSeeded.add(sql);
  } finally {
    editorialSeedPromises.delete(sql);
  }
}

export async function seedCatalog(sql: Sql) {
  await ensureEditorialLooks(sql);
  await ensureFashionLabels(sql);
  await ensureSeededCreators(sql, SEED_LOOKS);
  await recordRepoSeedLedger(sql);
}

export type ProfileExtras = {
  handle?: string;
  city?: string;
  bio?: string;
  linkUrl?: string;
  instagramHandle?: string;
};

export async function claimHandle(sql: Sql, userId: string, preferred: string): Promise<string> {
  const parsed = parseHandle(preferred);
  if (!parsed.ok) throw new PublicError(parsed.error);
  const taken = await sql<{ key: string }>`
    select key from username_namespace where key = username_key(${parsed.value})
      and not (kind = 'profile' and owner_id = ${userId})
      and (kind <> 'hold' or expires_at is null or expires_at > now())
    union all select key from username_reserved where key = username_key(${parsed.value}) limit 1
  `;
  if (taken[0]) throw new PublicError("That one's taken");
  return parsed.value;
}

export async function upsertProfile(sql: Sql, userId: string, displayName: string, extras?: ProfileExtras) {
  const name = displayName.trim() || "Creator";
  const handle = extras?.handle?.trim() ? await claimHandle(sql, userId, extras.handle) : null;
  try {
    await sql`select username_save_profile(${userId}, ${name}, ${handle}, ${extras?.city?.trim() ?? null}, ${extras?.bio?.trim() ?? null})`;
    if (extras?.linkUrl !== undefined || extras?.instagramHandle !== undefined) {
      await sql`
        update profiles
        set link_url = coalesce(${extras.linkUrl ?? null}, link_url),
            instagram_handle = coalesce(${extras.instagramHandle ?? null}, instagram_handle)
        where user_id = ${userId}
      `;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("username_required")) throw new PublicError("Pick a username first.", { status: 403 });
    if (message.includes("username_taken") || message.includes("duplicate key")) throw new PublicError("That one's taken");
    if (message.includes("username_invalid")) throw new PublicError("Can't use that one");
    if (message.includes("username_cooldown")) throw new PublicError("You can change your username once per cooldown period.");
    throw error;
  }
}

/** Read the signed-in account. Does not create a profile row. */
export async function loadAccount(sql: Sql, userId: string): Promise<AccountDetails | null> {
  const users = await sql<{ name: string; email: string }>`
    select name, email from "user" where id = ${userId} limit 1
  `;
  const user = users[0];
  if (!user) return null;
  const profiles = await sql<{ display_name: string; handle: string; city: string; bio: string; link_url: string; instagram_handle: string }>`
    select display_name, handle, city, bio, link_url, instagram_handle from profiles where user_id = ${userId} limit 1
  `;
  const profile = profiles[0];
  const accounts = await sql<{ id: string }>`
    select id from "account"
    where "userId" = ${userId} and "providerId" = 'credential'
    limit 1
  `;
  const published = await sql<{ count: number }>`
    select count(*)::int as count from looks where user_id = ${userId} and published = true
  `;
  const email = user.email;
  return {
    name: profile?.display_name || user.name,
    email,
    handle: profile?.handle || makeHandle(user.name, userId),
    city: profile?.city ?? "",
    bio: profile?.bio ?? "",
    linkUrl: profile?.link_url ?? "",
    instagramHandle: profile?.instagram_handle ?? "",
    publishedLookCount: Number(published[0]?.count ?? 0),
    hasPassword: Boolean(accounts[0]),
    emailLocked: userId === ADMIN_USER_ID || isAdminEmail(email),
  };
}

export async function creatorPayload(sql: Sql, userId: string, weights: RankWeights, viewerUserId?: string | null) {
  if (!userId) return null;
  const profiles = await sql<{
    user_id: string;
    display_name: string;
    handle: string;
    city: string;
    bio: string;
    link_url: string;
    instagram_handle: string;
  }>`
    select user_id, display_name, handle, city, bio, link_url, instagram_handle from profiles where user_id = ${userId} limit 1
  `;
  const profile = profiles[0];
  if (!profile) return null;
  const viewer = viewerUserId?.trim() || null;
  const blocked = viewer
    ? await sql<{ blocked_user_id: string }>`
        select blocked_user_id from user_blocks
        where blocker_user_id = ${viewer} and blocked_user_id = ${userId}
        limit 1
      `
    : [];
  const lookRows = blocked[0]
    ? []
    : await sql<LookRow>`
    select id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json,
           created_at, updated_at, collection_id, crop_json, credit_text, gallery_json
    from looks
    where published = true and user_id = ${userId}
    order by created_at desc
  `;
  const looks = lookRows.map(parseLook);
  const pins = looks.reduce((sum, look) => sum + look.tags.length, 0);
  const compared = looks.reduce((sum, look) => sum + lookStats(look).comparedCount, 0);
  const flags = await sql<{ scouted: boolean }>`
    select scouted from fashion_labels where id = ${userId} limit 1
  `;
  const isLabel = flags.length > 0;
  const counts = (await creatorCounts(sql, [userId])).get(userId) ?? { lookCount: 0, followerCount: 0 };
  const creator: CreatorProfile = {
    userId: profile.user_id,
    displayName: profile.display_name,
    handle: profile.handle,
    city: profile.city ?? "",
    bio: profile.bio ?? "",
    linkUrl: profile.link_url ?? "",
    instagramHandle: profile.instagram_handle ?? "",
    looks: looks.length,
    ...counts,
    pins,
    compared,
    score: rankScore(looks.length, pins, compared, weights),
    isLabel,
    scouted: isLabel ? Boolean(flags[0]?.scouted) : undefined,
  };
  return { creator, looks };
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof Error && error.message === "Unauthorized";
}
