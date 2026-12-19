import { createFileRoute } from "@tanstack/react-router";
import { ZodError } from "zod";
import { isSameSiteAllowed } from "@/lib/auth/same-site";
import { settleRequestError } from "@/lib/http/client-abort";
import { housesApiErrorSchema, listHousesResponseSchema } from "@/lib/labels/api-contract";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const Route = createFileRoute("/api/v1/houses")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isSameSiteAllowed(request.headers, request.method)) {
          return json(housesApiErrorSchema.parse({ error: "Forbidden" }), 403);
        }
        try {
          const { getSql } = await import("@/lib/db");
          const { readFashionLabels } = await import("@/server/services/houses");
          return json(listHousesResponseSchema.parse(await readFashionLabels(await getSql())), 200);
        } catch (error) {
          if (settleRequestError(error).handled) {
            return json(housesApiErrorSchema.parse({ error: "Client closed request" }), 499);
          }
          if (error instanceof ZodError) {
            console.error("[api/v1/houses] response does not match contract", error.issues);
            return json(housesApiErrorSchema.parse({ error: "Unable to serialize houses" }), 500);
          }
          console.error("[api/v1/houses] request failed", error);
          return json(housesApiErrorSchema.parse({ error: "Internal server error" }), 500);
        }
      },
    },
  },
});
