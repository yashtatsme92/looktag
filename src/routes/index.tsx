import { useEffect, useLayoutEffect } from "react";
import { createFileRoute, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { EchoHome } from "@/components/home/echo-home";
import { WideHome } from "@/components/home/wide-home";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { loadHomeFeed } from "@/lib/looks/looks-read";
import { memoPromise } from "@/lib/loading/memo-promise";
import { useLooksStore } from "@/lib/looks/store";
import { useChromeLayout } from "@/lib/pwa/use-wide-layout";
import { BOOT_FEED_READY_EVENT } from "@/lib/pwa/boot";
import { parseLegacyEchoHash } from "@/lib/home/echo";
import { feedShareMeta, shareHead } from "@/lib/share-meta";

export const Route = createFileRoute("/")({
  ssr: true,
  validateSearch: (search: Record<string, unknown>): { tab?: "following" } => ({
    tab: search.tab === "following" ? "following" : undefined,
  }),
  loader: async () => {
    try {
      return await memoPromise("home-feed", () => loadHomeFeed());
    } catch {
      return { looks: [], seedContentEnabled: false };
    }
  },
  staleTime: 30_000,
  head: ({ loaderData }) => shareHead(feedShareMeta(loaderData?.looks ?? [])),
  component: Home,
});

function Home() {
  const loaded = Route.useLoaderData();
  const { tab } = Route.useSearch();
  const navigate = useNavigate();
  const hash = useRouterState({ select: (state) => state.location.hash });
  useEffect(() => {
    const parsed = parseLegacyEchoHash(hash);
    if (!parsed) return;
    if (!parsed.lookId) {
      void navigate({ to: "/", hash: "", replace: true });
      return;
    }
    void navigate({ to: "/echo/$lookId", params: { lookId: parsed.lookId }, replace: true });
  }, [hash, navigate]);
  const storeLooks = useLooksStore((s) => s.looks);
  const hydrated = useLooksStore((s) => s.hydrated);
  const chrome = useChromeLayout();
  const looks = hydrated ? storeLooks : loaded.looks;
  const initialTab = tab === "following" ? "following" : "feed";

  useLayoutEffect(() => {
    document.documentElement.dataset.feedReady = "true";
    window.dispatchEvent(new Event(BOOT_FEED_READY_EVENT));
    useLooksStore.getState().applySeedContentFlag(loaded.seedContentEnabled);
    useLooksStore.setState({ looks: loaded.looks, hydrated: true, seedContentEnabled: loaded.seedContentEnabled });
    return () => {
      delete document.documentElement.dataset.feedReady;
    };
  }, [loaded.looks, loaded.seedContentEnabled]);

  return (
    <AppShell title="Looks" largeTitle flush header={looks.length > 0 ? "hidden" : "bar"}>
      {looks.length > 0 ? (
        chrome === "phone" ? <EchoHome looks={looks} initialTab={initialTab} /> : <WideHome looks={looks} initialTab={initialTab} />
      ) : (
        <div className="look-feed-empty flex h-full flex-col items-start justify-end gap-4 px-5 pb-8">
          <p className="look-feed-empty-title font-display text-4xl">No looks yet</p>
          <p className="look-feed-empty-copy max-w-56 text-sm">
            Sign in and publish the first shoppable outfit.
          </p>
          <Button asChild>
            <Link to="/create">
              <Plus className="size-4" />
              New look
            </Link>
          </Button>
        </div>
      )}
    </AppShell>
  );
}
