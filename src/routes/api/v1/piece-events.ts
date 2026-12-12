import { createFileRoute } from "@tanstack/react-router";
import { isSameSiteAllowed } from "@/lib/auth/same-site";
import { requestClientIp } from "@/lib/auth/request-client-ip.server";
import { getSql } from "@/lib/db";
import { consentView } from "@/lib/consent/policy";
import { readCookieHeader, storedFromCookieHeader } from "@/lib/consent/cookies";
import { classifyCountry, countryFromHeaders, gpcFromHeaders } from "@/lib/consent/region";
import {
  validPieceEventInput,
  VISITOR_COOKIE,
  newPieceVisitorIdentity,
  pieceVisitorCookie,
  pieceTrackingEnabled,
  readPieceVisitorIdentity,
  recordPieceEvents,
} from "@/server/services/piece-tracking";
import { pieceEventLimiter } from "@/server/services/piece-event-rate-limit";
import { isCrawler } from "@/lib/share-meta";

const json = (body: unknown, status: number, extraHeaders: Record<string, string> = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store", ...extraHeaders },
});

export const Route = createFileRoute("/api/v1/piece-events")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameSiteAllowed(request.headers, request.method)) return json({ error: "Forbidden" }, 403);
        const consent = consentView({
          region: classifyCountry(countryFromHeaders(request.headers)),
          stored: storedFromCookieHeader(request.headers.get("cookie")),
          gpc: gpcFromHeaders(request.headers),
        });
        if (!consent.load || !pieceTrackingEnabled()) return json({ ok: true }, 202);
        const ua = request.headers.get("user-agent") ?? "";
        const clientIp = requestClientIp();
        if (isCrawler(ua) || !pieceEventLimiter.allow(clientIp ?? "unknown")) {
          return json({ ok: true }, 202);
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json({ error: "Bad request" }, 400);
        }
        if (!validPieceEventInput(body)) return json({ error: "Bad request" }, 400);
        try {
          let issuedToken: string | null = null;
          let input = body;
          if (body.event === "view") {
            const cookieHeader = request.headers.get("cookie");
            let visitorId = readPieceVisitorIdentity(cookieHeader);
            if (!visitorId) {
              if (readCookieHeader(cookieHeader, VISITOR_COOKIE) !== null) return json({ ok: true }, 202);
              const identity = newPieceVisitorIdentity();
              if (!identity) return json({ ok: true }, 202);
              visitorId = identity.id;
              issuedToken = identity.token;
            }
            input = { ...body, visitorId };
          }
          const count = await recordPieceEvents(await getSql(), input);
          const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase();
          const secure = new URL(request.url).protocol === "https:" || forwardedProtocol === "https";
          const headers: Record<string, string> = {};
          if (issuedToken && count > 0) headers["set-cookie"] = pieceVisitorCookie(issuedToken, secure);
          return json({ ok: true, count }, 202, headers);
        } catch (error) {
          console.error("[api/v1/piece-events] request failed", error);
          return json({ error: "Internal server error" }, 500);
        }
      },
    },
  },
});
