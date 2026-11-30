import { createFileRoute } from "@tanstack/react-router";
import { isSameSiteAllowed } from "@/lib/auth/same-site";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

/** Test-only mailbox. Hidden unless FEEDBACK_CAPTURE=1 and this is not production. */
export const Route = createFileRoute("/api/v1/feedback/outbox")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { feedbackCaptureEnabled, feedbackCaptureSnapshot } = await import("@/server/services/feedback");
        if (!feedbackCaptureEnabled() || !isSameSiteAllowed(request.headers, request.method)) {
          return json({ error: "Not found" }, 404);
        }
        return json(feedbackCaptureSnapshot(), 200);
      },
      POST: async ({ request }) => {
        const { armFeedbackSendFailure, feedbackCaptureEnabled } = await import("@/server/services/feedback");
        if (!feedbackCaptureEnabled() || !isSameSiteAllowed(request.headers, request.method)) {
          return json({ error: "Not found" }, 404);
        }
        armFeedbackSendFailure();
        return json({ ok: true }, 200);
      },
      DELETE: async ({ request }) => {
        const { clearFeedbackCapture, feedbackCaptureEnabled } = await import("@/server/services/feedback");
        if (!feedbackCaptureEnabled() || !isSameSiteAllowed(request.headers, request.method)) {
          return json({ error: "Not found" }, 404);
        }
        clearFeedbackCapture();
        return json({ ok: true }, 200);
      },
    },
  },
});