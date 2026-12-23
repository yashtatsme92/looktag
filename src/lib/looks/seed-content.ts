import { EDITORIAL_USER_ID, isSeedCreatorId, type Look } from "./types.ts";

export const EDITORIAL_HANDLES = ["editorial", "editorial2"] as const;

/** Seed looks (`seed-*`) and House demo looks (`house-*`). */
export function isDemoLookId(id: string | null | undefined): boolean {
  const value = String(id ?? "");
  return value.startsWith("seed-") || value.startsWith("house-");
}

export function isHiddenSeedHandle(handle: string | null | undefined): boolean {
  const value = String(handle ?? "")
    .trim()
    .toLowerCase();
  return value === "editorial" || value === "editorial2";
}

export function isHiddenSeedCreator(
  userId: string | null | undefined,
  handle?: string | null,
): boolean {
  return isSeedCreatorId(userId) || isHiddenSeedHandle(handle);
}

export function isPublicDemoLook(look: Pick<Look, "id" | "userId">): boolean {
  return isDemoLookId(look.id) || isSeedCreatorId(look.userId);
}

/** Drop seed and House demo looks unless the sitewide flag is on. */
export function filterPublicLooks<T extends Pick<Look, "id" | "userId">>(
  looks: readonly T[],
  seedContentEnabled: boolean,
): T[] {
  if (seedContentEnabled) return [...looks];
  return looks.filter((look) => !isPublicDemoLook(look));
}

/**
 * Test servers can keep the seeded catalog visible with LOOKTAG_SEED_CONTENT=1.
 * Production stays on the stored flag, which defaults off.
 */
export function resolveSeedContentEnabled(stored: boolean): boolean {
  if (typeof process !== "undefined" && process.env.LOOKTAG_SEED_CONTENT === "1") return true;
  return stored === true;
}

/** Bundled seed/House looks are a boot fallback only while the flag is on. */
export function bootLooksForFlag<T>(seedContentEnabled: boolean, bundled: readonly T[]): T[] {
  return seedContentEnabled ? [...bundled] : [];
}

export function readSeedContentFromDocument(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.getAttribute("data-seed-content") === "on";
}

export function seedContentDataAttr(enabled: boolean | undefined): "on" | "off" {
  return enabled === true ? "on" : "off";
}

/** SQL predicates that hide seed and House demo rows. Empty when the flag is on. */
export function seedContentSqlClauses(alias = "l"): string[] {
  return [
    `${alias}.id not like 'seed-%'`,
    `${alias}.id not like 'house-%'`,
    `${alias}.user_id <> '${EDITORIAL_USER_ID}'`,
    `${alias}.user_id not like 'seed-%'`,
  ];
}

export function seedCreatorSqlClauses(profileAlias = "p"): string[] {
  return [
    `${profileAlias}.user_id <> '${EDITORIAL_USER_ID}'`,
    `${profileAlias}.user_id not like 'seed-%'`,
    `lower(${profileAlias}.handle) not in ('editorial', 'editorial2')`,
  ];
}
