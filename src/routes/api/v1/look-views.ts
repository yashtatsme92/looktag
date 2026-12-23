import { createFileRoute } from "@tanstack/react-router";
import { isSameSiteAllowed } from "@/lib/auth/same-site";
import { requestClientIp } from "@/lib/auth/request-client-ip.server";
import { getSql } from "@/lib/db";
import { consentView } from "@/lib/consent/policy";
import { storedFromCookieHeader } from "@/lib/consent/cookies";
import { classifyCountry, countryFromHeaders, gpcFromHeaders } from "@/lib/consent/region";
import { pieceEventLimiter } from "@/server/services/piece-event-rate-limit";
import { isBotUserAgent, recordLookView, validViewInput } from "@/server/services/shop-clicks";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const Route = createFileRoute("/api/v1/look-views")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameSiteAllowed(request.headers, request.method)) return json({ error: "Forbidden" }, 403);
        const consent = consentView({
          region: classifyCountry(countryFromHeaders(request.headers)),
          stored: storedFromCookieHeader(request.headers.get("cookie")),
          gpc: gpcFromHeaders(request.headers),
        });
        const userAgent = request.headers.get("user-agent");
        if (!consent.load || isBotUserAgent(userAgent)) return json({ ok: true }, 202);
        if (!pieceEventLimiter.allow(requestClientIp() ?? "unknown")) return json({ ok: true }, 202);
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json({ error: "Bad request" }, 400);
        }
        if (!validViewInput(body)) return json({ error: "Bad request" }, 400);
        try {
          const { readRequestUser } = await import("@/server/services/profiles");
          const viewer = await readRequestUser(request).catch(() => null);
          const counted = await recordLookView(await getSql(), {
            lookId: body.lookId,
            sessionId: body.sessionId,
            viewerUserId: viewer?.id ?? null,
            userAgent,
          });
          return json({ ok: true, counted }, 202);
        } catch (error) {
          console.error("[api/v1/look-views] request failed", error);
          return json({ ok: true }, 202);
        }
      },
    },
  },
});
