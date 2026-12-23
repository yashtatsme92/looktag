import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useChromeLayout } from "@/lib/pwa/use-wide-layout";
import { AppShell } from "@/components/layout/app-shell";
import { LookPlate } from "@/components/looks/look-plate";
import { WideLook } from "@/components/looks/wide-look";
import { Button } from "@/components/ui/button";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { lookViewFrom } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/runtime";
import { funnelUserState } from "@/lib/looks/funnel";
import { lookDetailUsesSplit } from "@/lib/looks/look-detail-layout";
import { resolveLookPageLook } from "@/lib/looks/look-page";
import { useLook } from "@/lib/looks/store";
import { ownsLook } from "@/lib/looks/types";
import { recordPieceViews } from "@/lib/looks/piece-tracking";
import { recordLookView } from "@/lib/looks/shop-out";
import type { Look } from "@/lib/looks/types";

export function LookPageView({ lookId, ssrLook }: { lookId: string; ssrLook: Look | null }) {
  const lookFromStore = useLook(lookId);
  const { user } = useCurrentUserState();
  const chrome = useChromeLayout();
  const look = resolveLookPageLook(lookId, ssrLook, lookFromStore);

  useEffect(() => {
    if (!look) return;
    const from =
      typeof document === "undefined" ? "deeplink" : lookViewFrom(document.referrer, window.location.origin);
    track("look_viewed", { look_id: look.id, from });
    recordPieceViews(look);
    recordLookView(look.id);
  }, [look?.id]);

  if (!look) {
    return (
      <AppShell title="Look" backTo="/">
        <h1 className="font-display text-4xl">Look not found</h1>
        <p className="mt-3 text-muted-foreground">It may have been deleted.</p>
        <Button asChild className="mt-6">
          <Link to="/">Back to looks</Link>
        </Button>
      </AppShell>
    );
  }

  const mine = ownsLook(look, user?.id);
  const state = funnelUserState(Boolean(user));

  return (
    <AppShell title={look.title} backTo="/" flush header="hidden">
      {lookDetailUsesSplit(chrome) ? (
        <WideLook look={look} userState={state} canEdit={mine} />
      ) : (
        <LookPlate look={look} userState={state} canEdit={mine} />
      )}
    </AppShell>
  );
}
