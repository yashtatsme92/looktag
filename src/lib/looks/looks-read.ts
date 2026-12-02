import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { readCreator } from "@/server/services/profiles";
import { readLookById, readPublicLookList, readRankedCreators } from "@/server/services/looks";

export const listPublicLooks = createServerFn({ method: "GET" }).handler(async () => {
  return readPublicLookList(await getSql());
});

export const getLookById = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => readLookById(await getSql(), id));

export const listRankedCreators = createServerFn({ method: "GET" }).handler(async () => {
  return readRankedCreators(await getSql());
});

export const getCreator = createServerFn({ method: "GET" })
  .validator((userId: string) => userId)
  .handler(async ({ data: userId }) => readCreator(await getSql(), userId));
