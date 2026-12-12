import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { readOwnedPieceStats } from "@/server/services/piece-tracking";

export const getMyPieceStats = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => readOwnedPieceStats(await getSql(), context.userId));
