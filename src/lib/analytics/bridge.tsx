import { useEffect } from "react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { bootAnalyticsFromEnv, installAnalyticsReaders } from "@/lib/analytics/browser";
import { rememberAiReferral } from "@/lib/analytics/ai-referrer";
import { captureAiReferral, identify, setAnalyticsSignedIn } from "@/lib/analytics/runtime";
import { isPrivateClaimsPath } from "@/lib/analytics/config";

/** No visual output. Boots PostHog only when consent and the key both exist. */
export function AnalyticsBridge() {
  const { user, isPending } = useCurrentUserState();
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isPrivateClaimsPath(window.location.pathname)) return;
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
    if (isPrivateClaimsPath(window.location.pathname)) return;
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