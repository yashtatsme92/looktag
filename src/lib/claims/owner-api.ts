import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import {
  publishOwnedLook,
  readOwnedLooks,
  readOwnedUnpublishedLook,
  readOwnedUnpublishedLooks,
  unpublishOwnedLook,
} from "@/server/services/claims-owner";

export const getMyLooks = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => readOwnedLooks(await getSql(), context.userId));

export const getMyUnpublishedLooks = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => readOwnedUnpublishedLooks(await getSql(), context.userId));

export const getMyUnpublishedLook = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((lookId: string) => lookId.slice(0, 128))
  .handler(async ({ context, data }) => readOwnedUnpublishedLook(await getSql(), context.userId, data));

export const publishMyLook = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((lookId: string) => lookId.slice(0, 128))
  .handler(async ({ context, data }) => publishOwnedLook(await getSql(), context.userId, data));

export const unpublishMyLook = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((lookId: string) => lookId.slice(0, 128))
  .handler(async ({ context, data }) => unpublishOwnedLook(await getSql(), context.userId, data));
