import { createFileRoute } from "@tanstack/react-router";
import { isSameSiteAllowed } from "@/lib/auth/same-site";
import { settleRequestError } from "@/lib/http/client-abort";
import { echoResponseSchema, getLookRequestSchema, looksApiErrorSchema } from "@/lib/looks/api-contract";

const json = (body: unknown, status: number, cache = "no-store") =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": cache },
  });

export const Route = createFileRoute("/api/v1/looks/$id/echo")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        if (!isSameSiteAllowed(request.headers, request.method)) {
          return json(looksApiErrorSchema.parse({ error: "Forbidden" }), 403);
        }
        const parsed = getLookRequestSchema.safeParse(params);
        if (!parsed.success) return json(looksApiErrorSchema.parse({ error: "Bad request" }), 400);
        try {
          const { getSql } = await import("@/lib/db");
          const { getEchoLooks } = await import("@/server/services/echo");
          const result = await getEchoLooks(await getSql(), parsed.data.id);
          if (!result) return json(looksApiErrorSchema.parse({ error: "Not found" }), 404);
          const payload = {
            source: result.source,
            matches: result.matches.map(({ look, score, why, signals }) => ({ look, score, why, signals })),
            isSparse: result.isSparse,
            isEmpty: result.isEmpty,
            version: result.version,
          };
          const response = echoResponseSchema.safeParse(payload);
          if (!response.success) {
            console.warn(
              "[api/v1/looks/echo] response does not match contract",
              response.error.issues.map(({ path, code }) => ({ path, code })),
            );
            return json(looksApiErrorSchema.parse({ error: "Unable to serialize echo" }), 500);
          }
          return json(response.data, 200, "public, max-age=60, stale-while-revalidate=300");
        } catch (error) {
          if (settleRequestError(error).handled) {
            return json(looksApiErrorSchema.parse({ error: "Client closed request" }), 499);
          }
          console.error("[api/v1/looks/echo] request failed", error);
          return json(looksApiErrorSchema.parse({ error: "Internal server error" }), 500);
        }
      },
    },
  },
});
