import { createFileRoute } from "@tanstack/react-router";
import { appBuiltAt, appVersion, currentAppCommit } from "@/lib/build-info";

/** Render health checks should use GET /api/version. It does not touch the database. */
export const Route = createFileRoute("/api/version")({
  server: {
    handlers: {
      GET: async () =>
        new Response(
          JSON.stringify({ version: appVersion, commit: currentAppCommit(), builtAt: appBuiltAt }),
          {
            status: 200,
            headers: {
              "content-type": "application/json; charset=utf-8",
              "cache-control": "no-store",
            },
          },
        ),
    },
  },
});
