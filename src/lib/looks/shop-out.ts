import { readBootFromDocument } from "@/lib/consent/client";
import { consentView } from "@/lib/consent/policy";

export type ShopSurface = "look_page" | "drawer" | "profile";

/**
 * Same-origin outbound link for a piece. The server resolves the destination
 * from the stored piece; `to` only picks one of that piece's stored URLs.
 */
export function shopOutHref(lookId: string | undefined, pieceId: string, surface: ShopSurface, to?: string): string | undefined {
  if (!lookId || !pieceId) return to;
  const params = new URLSearchParams({ surface });
  if (to) params.set("to", to);
  return `/out/piece/${encodeURIComponent(lookId)}/${encodeURIComponent(pieceId)}?${params.toString()}`;
}

const VIEW_SESSION_KEY = "lt_view_session";

function viewSessionId(): string | null {
  try {
    let id = window.sessionStorage.getItem(VIEW_SESSION_KEY);
    if (!id || !/^[A-Za-z0-9_-]{16,64}$/.test(id)) {
      const bytes = crypto.getRandomValues(new Uint8Array(18));
      id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      window.sessionStorage.setItem(VIEW_SESSION_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

/** Best-effort look view for Creator Insights. Consent-gated; never throws. */
export function recordLookView(lookId: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  try {
    if (!consentView(readBootFromDocument()).load) return;
  } catch {
    return;
  }
  const sessionId = viewSessionId();
  if (!sessionId) return;
  void fetch("/api/v1/look-views", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ lookId, sessionId }),
    keepalive: true,
  }).catch(() => undefined);
}
