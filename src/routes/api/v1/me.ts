import { createFileRoute } from "@tanstack/react-router";
import { isSameSiteAllowed } from "@/lib/auth/same-site";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const Route = createFileRoute("/api/v1/me")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isSameSiteAllowed(request.headers, request.method)) {
          return json({ error: "Forbidden" }, 403);
        }
        const { readRequestUser } = await import("@/server/services/profiles");
        const user = await readRequestUser(request);
        if (!user) return json({ error: "Unauthorized" }, 401);
        const { getSql } = await import("@/lib/db");
        const { usernameOnboardingNeeded } = await import("@/lib/usernames/signup.server");
        const sql = await getSql();
        const rows = await sql<{ handle: string }>`select handle from profiles where user_id = ${user.id} limit 1`;
        const username = rows[0]?.handle ?? null;
        const needsUsername = !username && (await usernameOnboardingNeeded(sql, user.id));
        return json({ user, username, needsUsername }, 200);
      },
      DELETE: async ({ request }) => {
        const { handleDeleteMe } = await import("@/server/http/me-delete");
        return handleDeleteMe(request);
      },
    },
  },
});
