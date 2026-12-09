import { createFileRoute } from "@tanstack/react-router";
import { isSameSiteAllowed } from "@/lib/auth/same-site";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

/** One-time pick-a-username step for new native / OAuth accounts. Same rules as the web picker. */
export const Route = createFileRoute("/api/v1/me/username")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameSiteAllowed(request.headers, request.method)) return json({ error: "Forbidden" }, 403);
        const { userFromRequest } = await import("@/lib/auth/request-user.server");
        const user = await userFromRequest(request);
        if (!user) return json({ error: "Unauthorized" }, 401);
        const { setUsernameRequestSchema } = await import("@looktag/shared/account-api");
        const body = setUsernameRequestSchema.safeParse(await request.json().catch(() => null));
        const { parseHandle } = await import("@/lib/looks/handle");
        const { USERNAME_INVALID, USERNAME_REQUIRED, usernameDbFailure } = await import("@/lib/usernames/signup");
        if (!body.success) return json({ error: USERNAME_REQUIRED }, 400);
        const parsed = parseHandle(body.data.username);
        if (!parsed.ok) return json({ error: USERNAME_INVALID }, 400);
        const { getSql } = await import("@/lib/db");
        const { chooseFirstUsername } = await import("@/lib/usernames/signup.server");
        try {
          const username = await chooseFirstUsername(await getSql(), user.id, parsed.value);
          return json({ username }, 200);
        } catch (error) {
          const failure = usernameDbFailure(error);
          if (failure) return json({ error: failure.message }, failure.code === "USERNAME_TAKEN" ? 409 : 400);
          console.error("[api/v1/me/username] failed", error);
          return json({ error: "Internal server error" }, 500);
        }
      },
    },
  },
});
