import { userFromRequest } from "../../lib/auth/request-user.server.ts";
import type { Sql } from "../../lib/db.ts";
import { isLabelUserId } from "../../lib/labels/model.ts";
import { creatorPayload, loadAccount } from "../../lib/looks/looks-shared.ts";
import { readPublicSettings } from "../../lib/looks/public-read.ts";

/** Account row for the signed-in user. Reads only. Never seeds. */
export async function readMyAccount(sql: Sql, userId: string) {
  return loadAccount(sql, userId);
}

/** Public creator payload. Reads only. Never seeds. */
export async function readCreator(sql: Sql, userId: string) {
  const settings = await readPublicSettings(sql);
  if (isLabelUserId(userId) && !settings.labelsEnabled) return null;
  return creatorPayload(sql, userId, {
    look: settings.scoreLook,
    pin: settings.scorePin,
    compared: settings.scoreCompared,
  });
}

/** Session user for GET /api/v1/me. Same object the route returned before. */
export function readRequestUser(request: Request) {
  return userFromRequest(request);
}
