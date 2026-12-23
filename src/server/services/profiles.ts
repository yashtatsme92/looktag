import { userFromRequest } from "../../lib/auth/request-user.server.ts";
import type { Sql } from "../../lib/db.ts";
import { isLabelUserId } from "../../lib/labels/model.ts";
import { creatorPayload, loadAccount } from "../../lib/looks/looks-shared.ts";
import { readPublicSettings } from "../../lib/looks/public-read.ts";
import { filterPublicLooks, isHiddenSeedCreator } from "../../lib/looks/seed-content.ts";

/** Account row for the signed-in user. Reads only. Never seeds. */
export async function readMyAccount(sql: Sql, userId: string) {
  return loadAccount(sql, userId);
}

/** Public creator payload. Reads only. Never seeds. */
export async function readCreator(sql: Sql, userId: string) {
  const settings = await readPublicSettings(sql);
  if (isLabelUserId(userId) && !settings.labelsEnabled) return null;
  if (!settings.seedContentEnabled && isHiddenSeedCreator(userId)) return null;
  const payload = await creatorPayload(sql, userId, {
    look: settings.scoreLook,
    pin: settings.scorePin,
    compared: settings.scoreCompared,
  });
  if (!payload) return null;
  if (!settings.seedContentEnabled && isHiddenSeedCreator(payload.creator.userId, payload.creator.handle)) {
    return null;
  }
  return {
    ...payload,
    looks: filterPublicLooks(payload.looks, settings.seedContentEnabled),
  };
}

/** Session user for GET /api/v1/me. Same object the route returned before. */
export function readRequestUser(request: Request) {
  return userFromRequest(request);
}
