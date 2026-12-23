import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/v1/looks/parse-link")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleParseLink } = await import("@/server/http/parse-link");
        return handleParseLink(request);
      },
    },
  },
});
