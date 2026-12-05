import { PublicError } from "../errors/public-error.ts";
import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { type Look } from "./types";
import { deleteOwnedLook, persistLook } from "@/server/services/look-writes";

export const saveLook = createServerFn({ method: "POST" })
  .validator((look: Look) => look)
  .middleware([authMiddleware])
  .handler(async ({ context, data: incoming }) => {
    return persistLook(await getSql(), context.userId, incoming);
  });

export const deleteLook = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data: id }) => {
    try {
      return await deleteOwnedLook(await getSql(), context.userId, id);
    } catch (error) {
      // The web editor treats a missing row as already gone. A real owner
      // mismatch still surfaces. The HTTP API maps both itself.
      if (error instanceof PublicError && error.status === 404) return { id };
      throw error;
    }
  });
