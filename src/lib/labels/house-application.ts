import type { Sql } from "../providers/db/types.ts";
import { PublicError } from "../errors/public-error.ts";
import {
  collectionSlug,
  houseCoverDraft,
  houseDeclineReason,
  LABEL_ID_PREFIX,
  normalizeHouseWebsite,
  parseHouseStatus,
  type FashionLabel,
  type HouseStatus,
} from "./model.ts";

const HOUSE_STATUSES: HouseStatus[] = ["pending", "approved", "rejected", "disabled", "hold"];

type HouseRow = {
  id: string;
  name: string;
  handle: string;
  bio: string;
  city: string;
  moods_json: string;
  scouted: boolean;
  created_at: number;
  status?: string | null;
  owner_user_id?: string | null;
  website?: string | null;
  cover_src?: string | null;
  decline_reason?: string | null;
};

export type HouseApplyInput = {
  name: string;
  city: string;
  bio: string;
  moods: string[];
};

export type HouseUpdateInput = HouseApplyInput & {
  website?: string;
  coverSrc?: string;
};

function parseMoods(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function parseHouse(row: HouseRow): FashionLabel {
  return {
    id: row.id,
    name: row.name,
    handle: row.handle,
    bio: row.bio,
    city: row.city,
    moods: parseMoods(row.moods_json),
    scouted: Boolean(row.scouted),
    status: parseHouseStatus(row.status),
    ownerUserId: row.owner_user_id ? String(row.owner_user_id) : undefined,
    createdAt: Number(row.created_at),
    website: row.website ? String(row.website) : "",
    coverSrc: row.cover_src ? String(row.cover_src) : "",
    declineReason: row.decline_reason ? String(row.decline_reason) : "",
  };
}

async function readHouseById(sql: Sql, id: string): Promise<FashionLabel | null> {
  const rows = await sql<HouseRow>`
    select id, name, handle, bio, city, moods_json, scouted, created_at, status, owner_user_id, website, cover_src, decline_reason
    from fashion_labels where id = ${id} limit 1
  `;
  return rows[0] ? parseHouse(rows[0]) : null;
}

export async function readOwnedHouseApplication(sql: Sql, userId: string): Promise<FashionLabel | null> {
  const rows = await sql<HouseRow>`
    select id, name, handle, bio, city, moods_json, scouted, created_at, status, owner_user_id, website, cover_src, decline_reason
    from fashion_labels
    where owner_user_id = ${userId}
    order by created_at desc
    limit 1
  `;
  return rows[0] ? parseHouse(rows[0]) : null;
}

async function countOwnedHouses(sql: Sql, userId: string): Promise<number> {
  const rows = await sql<{ n: number }>`
    select count(*)::int as n from fashion_labels where owner_user_id = ${userId}
  `;
  return Number(rows[0]?.n ?? 0);
}

async function uniqueHouseHandle(sql: Sql, name: string, userId: string): Promise<string> {
  const base = collectionSlug(name).replace(/-/g, "").slice(0, 14) || "house";
  const suffix = userId.replace(/[^a-z0-9]/gi, "").slice(-6) || "xx";
  const candidate = `${base}${suffix}`.slice(0, 24);
  for (let i = 1; i < 10000; i++) {
    const tail = i === 1 ? "" : String(i);
    const handle = candidate.slice(0, 24 - tail.length) + tail;
    const existing = await sql<{ taken: boolean }>`
      select exists(select 1 from username_namespace where key=username_key(${handle})
        and (kind <> 'hold' or expires_at is null or expires_at > now()))
        or exists(select 1 from username_reserved where key=username_key(${handle})) as taken
    `;
    if (!existing[0]?.taken) return handle;
  }
  throw new PublicError("Can't use that one");
}

function trimmedApply(input: HouseApplyInput) {
  const name = input.name.trim();
  if (name.length < 2) throw new PublicError("Give the house a name.");
  return {
    name,
    city: input.city.trim(),
    bio: input.bio.trim(),
    moods: input.moods.slice(0, 4),
  };
}

/** Update the owner's existing house. A declined house goes back to pending. */
export async function updateOwnedHouseApplication(
  sql: Sql,
  userId: string,
  input: HouseUpdateInput,
): Promise<FashionLabel | null> {
  const fields = trimmedApply(input);
  const house = await readOwnedHouseApplication(sql, userId);
  if (!house) throw new PublicError("Register a house first.");
  const nextStatus = house.status === "rejected" ? "pending" : house.status;
  const website = input.website === undefined ? (house.website ?? "") : normalizeHouseWebsite(input.website);
  const coverSrc = input.coverSrc === undefined ? (house.coverSrc ?? "") : houseCoverDraft(input.coverSrc);
  const declineReason = nextStatus === "pending" && house.status === "rejected" ? "" : (house.declineReason ?? "");
  await sql`
    update fashion_labels
    set name = ${fields.name},
        bio = ${fields.bio},
        city = ${fields.city},
        moods_json = ${JSON.stringify(fields.moods)},
        status = ${nextStatus},
        website = ${website},
        cover_src = ${coverSrc},
        decline_reason = ${declineReason}
    where id = ${house.id} and owner_user_id = ${userId}
  `;
  return readOwnedHouseApplication(sql, userId);
}

/**
 * First apply inserts one pending house. A later apply never inserts a second
 * row: a declined house is updated and returned to pending.
 */
export async function applyHouseForOwner(
  sql: Sql,
  userId: string,
  input: HouseApplyInput,
): Promise<FashionLabel | null> {
  const fields = trimmedApply(input);
  const existing = await readOwnedHouseApplication(sql, userId);
  if (existing) {
    if (existing.status === "rejected") {
      return updateOwnedHouseApplication(sql, userId, {
        ...fields,
        website: existing.website,
        coverSrc: existing.coverSrc,
      });
    }
    return existing;
  }
  const handle = await uniqueHouseHandle(sql, fields.name, userId);
  const id = `${LABEL_ID_PREFIX}${userId.slice(0, 8)}-${handle}`.slice(0, 48);
  const now = Date.now();
  try {
    await sql`
      insert into fashion_labels (
        id, name, handle, bio, city, moods_json, scouted, created_at, status, owner_user_id, decline_reason
      ) values (
        ${id}, ${fields.name}, ${handle}, ${fields.bio}, ${fields.city},
        ${JSON.stringify(fields.moods)}, false, ${now}, 'pending', ${userId}, ''
      )
    `;
  } catch (error) {
    const raced = await readOwnedHouseApplication(sql, userId);
    if (raced) return raced;
    throw error;
  }
  if ((await countOwnedHouses(sql, userId)) > 1) {
    throw new PublicError("This account already has a House application.");
  }
  return readHouseById(sql, id);
}

export async function setHouseApplicationStatus(
  sql: Sql,
  input: { id: string; status: HouseStatus; reason?: string },
): Promise<FashionLabel | null> {
  if (!HOUSE_STATUSES.includes(input.status)) {
    throw new PublicError("That house status is not valid.");
  }
  const declineReason = input.status === "rejected" ? houseDeclineReason(input.reason) : "";
  if (input.status !== "approved") {
    await sql`
      update fashion_labels
      set status = ${input.status}, scouted = false, decline_reason = ${declineReason}
      where id = ${input.id}
    `;
  } else {
    await sql`
      update fashion_labels
      set status = ${input.status}, decline_reason = ${declineReason}
      where id = ${input.id}
    `;
  }
  return readHouseById(sql, input.id);
}
