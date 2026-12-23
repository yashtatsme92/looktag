import { createFileRoute } from "@tanstack/react-router";
import { ZodError } from "zod";
import { isSameSiteAllowed } from "@/lib/auth/same-site";
import { settleRequestError } from "@/lib/http/client-abort";
import { decodeLookCursor, InvalidLookCursorError } from "@/lib/looks/look-cursor";
import {
  listLooksPageResponseSchema,
  listLooksRequestSchema,
  lookResponseSchema,
  looksApiErrorSchema,
  looksListIsPaged,
  looksPageLimit,
} from "@/lib/looks/api-contract";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const Route = createFileRoute("/api/v1/looks")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isSameSiteAllowed(request.headers, request.method)) {
          return json(looksApiErrorSchema.parse({ error: "Forbidden" }), 403);
        }
        try {
          const query = listLooksRequestSchema.parse(Object.fromEntries(new URL(request.url).searchParams));
          const { getSql } = await import("@/lib/db");
          const { userFromRequest } = await import("@/lib/auth/request-user.server");
          const sql = await getSql();
          const viewer = await userFromRequest(request);
          if (!looksListIsPaged(query)) {
            const { readPublicLookList } = await import("@/server/services/looks");
            const looks = await readPublicLookList(sql, viewer?.id ?? null);
            const response = [];
            for (const look of looks) {
              const parsed = lookResponseSchema.safeParse(look);
              if (parsed.success) {
                response.push(parsed.data);
              } else {
                console.warn(
                  "[api/v1/looks] skipping look that does not match response contract",
                  parsed.error.issues.map(({ path, code }) => ({ path, code })),
                );
              }
            }
            return json(response, 200);
          }
          const cursor = query.cursor ? decodeLookCursor(query.cursor) : null;
          const { readPublicLookPage } = await import("@/server/services/looks");
          const page = await readPublicLookPage(sql, {
            limit: looksPageLimit(query),
            cursor,
            viewerUserId: viewer?.id ?? null,
          });
          return json(listLooksPageResponseSchema.parse(page), 200);
        } catch (error) {
          if (settleRequestError(error).handled) {
            return json(looksApiErrorSchema.parse({ error: "Client closed request" }), 499);
          }
          if (error instanceof ZodError || error instanceof InvalidLookCursorError) {
            return json(looksApiErrorSchema.parse({ error: "Bad request" }), 400);
          }
          console.error("[api/v1/looks] request failed", error);
          return json(looksApiErrorSchema.parse({ error: "Internal server error" }), 500);
        }
      },
      POST: async ({ request }) => {
        const { handleCreateLook } = await import("@/server/http/looks-write");
        return handleCreateLook(request);
      },
    },
  },
});
