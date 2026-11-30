import { createFileRoute } from "@tanstack/react-router";
import { isSameSiteAllowed } from "@/lib/auth/same-site";
import { createFeedbackLimiter } from "@/lib/feedback/rate-limit";

const limiter = createFeedbackLimiter();

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

/** IP stays in this process for the rate limit. It is not stored or emailed. */
function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first.slice(0, 64);
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  return "unknown";
}

export const Route = createFileRoute("/api/v1/feedback")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameSiteAllowed(request.headers, request.method)) {
          return json({ error: "Forbidden" }, 403);
        }
        let body: Record<string, unknown>;
        try {
          const parsed = (await request.json()) as unknown;
          if (!parsed || typeof parsed !== "object") return json({ error: "Invalid" }, 400);
          body = parsed as Record<string, unknown>;
        } catch {
          return json({ error: "Invalid" }, 400);
        }
        const { userFromRequest } = await import("@/lib/auth/request-user.server");
        const { getSql } = await import("@/lib/db");
        const { appVersion, currentAppCommit } = await import("@/lib/build-info");
        const { cleanAgent: scrubAgent } = await import("@/lib/feedback/message");
        const { noteFeedbackEmail, submitFeedback } = await import("@/server/services/feedback");
        const { send } = await import("@/lib/providers/email");
        const user = await userFromRequest(request);
        const sql = await getSql();
        const result = await submitFeedback(sql, body, {
          now: new Date(),
          ip: clientIp(request),
          user: user ? { id: user.id, email: user.email } : null,
          limiter,
          send,
          version: appVersion,
          commit: currentAppCommit(),
          userAgent: scrubAgent(request.headers.get("user-agent") ?? ""),
        });
        if (result.status === "invalid") return json({ error: "Invalid" }, 400);
        if (result.status === "limited") return json({ error: "rate_limited" }, 429);
        if (result.status === "send_failed") return json({ error: "send_failed" }, 502);
        if (result.status === "ok" && result.email) noteFeedbackEmail(result.email);
        return json({ ok: true }, 200);
      },
    },
  },
});
