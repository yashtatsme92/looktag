import { useEffect } from "react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { bootAnalyticsFromEnv, installAnalyticsReaders } from "@/lib/analytics/browser";
import { rememberAiReferral } from "@/lib/analytics/ai-referrer";
import { captureAiReferral, identify, setAnalyticsSignedIn } from "@/lib/analytics/runtime";

/** No visual output. Boots PostHog only when consent and the key both exist. */
export function AnalyticsBridge() {
  const { user, isPending } = useCurrentUserState();
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.pathname.startsWith("/preview/")) return;
    const params = new URLSearchParams(window.location.search);
    rememberAiReferral({
      referrer: document.referrer,
      utmSource: params.get("utm_source") ?? "",
      pathname: window.location.pathname,
      storage: window.sessionStorage,
    });
    captureAiReferral(window.sessionStorage);
  }, []);
  useEffect(() => {
    if (isPending) return;
    if (window.location.pathname.startsWith("/preview/")) return;
    installAnalyticsReaders();
    setAnalyticsSignedIn(Boolean(user?.id));
    let alive = true;
    void bootAnalyticsFromEnv().then((loaded) => {
      if (!alive) return;
      if (loaded) captureAiReferral(window.sessionStorage);
      if (!loaded || !user?.id) return;
      identify(user.id);
    });
    return () => {
      alive = false;
    };
  }, [isPending, user?.id]);
  return null;
}