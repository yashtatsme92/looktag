import { createFileRoute } from "@tanstack/react-router";
import { isSameSiteAllowed } from "@/lib/auth/same-site";
import { settleRequestError } from "@/lib/http/client-abort";
import { getHouseRequestSchema, getHouseResponseSchema, housesApiErrorSchema } from "@/lib/labels/api-contract";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const Route = createFileRoute("/api/v1/houses/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        if (!isSameSiteAllowed(request.headers, request.method)) {
          return json(housesApiErrorSchema.parse({ error: "Forbidden" }), 403);
        }
        const parsed = getHouseRequestSchema.safeParse(params);
        if (!parsed.success) return json(housesApiErrorSchema.parse({ error: "Bad request" }), 400);
        try {
          const { getSql } = await import("@/lib/db");
          const { readFashionLabel } = await import("@/server/services/houses");
          const house = await readFashionLabel(await getSql(), parsed.data.id);
          if (!house) return json(housesApiErrorSchema.parse({ error: "Not found" }), 404);
          const response = getHouseResponseSchema.safeParse(house);
          if (!response.success) {
            console.warn(
              "[api/v1/houses] house does not match response contract",
              response.error.issues.map(({ path, code }) => ({ path, code })),
            );
            return json(housesApiErrorSchema.parse({ error: "Unable to serialize house" }), 500);
          }
          return json(response.data, 200);
        } catch (error) {
          if (settleRequestError(error).handled) {
            return json(housesApiErrorSchema.parse({ error: "Client closed request" }), 499);
          }
          console.error("[api/v1/houses] request failed", error);
          return json(housesApiErrorSchema.parse({ error: "Internal server error" }), 500);
        }
      },
    },
  },
});
