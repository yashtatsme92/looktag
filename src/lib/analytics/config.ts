/**
 * PostHog init options. The SDK is not loaded until consent is granted, so the
 * live config uses localStorage+cookie. Memory is the pre-consent state: no SDK.
 */
function containsPrivatePreviewPath(value: unknown): boolean {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value, typeof window === "undefined" ? "https://looktag.invalid" : window.location.origin);
    if (url.pathname.startsWith("/preview/")) return true;
    for (let next of url.searchParams.getAll("next")) {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          if (new URL(next, url.origin).pathname.startsWith("/preview/")) return true;
        } catch {
          break;
        }
        try {
          next = decodeURIComponent(next);
        } catch {
          break;
        }
      }
    }
  } catch {
    return false;
  }
  return false;
}

export function posthogInitConfig(consentGranted: boolean) {
  return {
    api_host: "/ingest",
    ui_host: "https://eu.posthog.com",
    persistence: consentGranted ? "localStorage+cookie" : "memory",
    capture_pageview: true,
    capture_pageleave: true,
    autocapture: false,
    capture_exceptions: true,
    before_send(event: { properties?: Record<string, unknown> } | null) {
      if (!event) return null;
      if (typeof window !== "undefined" && containsPrivatePreviewPath(window.location.pathname)) return null;
      const properties = event.properties ?? {};
      if (
        containsPrivatePreviewPath(properties.$current_url) ||
        containsPrivatePreviewPath(properties.$referrer) ||
        containsPrivatePreviewPath(properties.next) ||
        (typeof properties.$pathname === "string" && properties.$pathname.startsWith("/preview/"))
      ) {
        return null;
      }
      return event;
    },
    capture_performance: {
      web_vitals: true,
      web_vitals_allowed_metrics: ["LCP", "INP", "CLS", "FCP"] as Array<"LCP" | "INP" | "CLS" | "FCP">,
    },
    disable_session_recording: true,
    ip: false,
  };
}

export type PosthogInitConfig = ReturnType<typeof posthogInitConfig>;
