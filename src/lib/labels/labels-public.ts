import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import {
  readFashionCollection,
  readFashionCollections,
  readFashionLabel,
  readFashionLabels,
  readFashionStyles,
  readHousesAvailability,
  readRankedLabels,
} from "@/server/services/houses";

export const getHousesAvailability = createServerFn({ method: "GET" }).handler(async () => {
  return readHousesAvailability(await getSql());
});

export const listFashionLabels = createServerFn({ method: "GET" }).handler(async () => {
  return readFashionLabels(await getSql());
});

export const listFashionCollections = createServerFn({ method: "GET" }).handler(async () => {
  return readFashionCollections(await getSql());
});

export const getFashionLabel = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => readFashionLabel(await getSql(), id));

export const getFashionCollection = createServerFn({ method: "GET" })
  .validator((input: { labelId: string; collectionId: string }) => input)
  .handler(async ({ data }) => readFashionCollection(await getSql(), data));

export const listFashionStyles = createServerFn({ method: "GET" }).handler(async () => {
  return readFashionStyles(await getSql());
});

export const listRankedLabels = createServerFn({ method: "GET" }).handler(async () => {
  return readRankedLabels(await getSql());
});
