import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  applyLookOriginScroll,
  captureLookOrigin,
  consumeLookRestore,
  isLookDetailPath,
  isLookRestorePending,
  readLookOrigin,
  readSurfaceScroll,
} from "@/lib/nav/back";

function tileIdFromEvent(event: Event): string | null {
  const target = event.target;
  if (!(target instanceof Element)) return null;
  const tile = target.closest<HTMLElement>("[data-look-id]");
  if (tile?.dataset.lookId) return tile.dataset.lookId;
  const link = target.closest<HTMLAnchorElement>("a[href*='/looks/']");
  const href = link?.getAttribute("href") ?? "";
  const match = /\/looks\/([^/?#]+)/.exec(href);
  return match?.[1] ?? null;
}

function restoreSoon() {
  const snapshot = readLookOrigin();
  if (!snapshot) return;
  const started = performance.now();
  const apply = () => {
    applyLookOriginScroll(snapshot);
    if (performance.now() - started < 900) requestAnimationFrame(apply);
  };
  requestAnimationFrame(apply);
}

/** Records the page a look was opened from, then puts tab and scroll back on Back. */
export function LookOriginTracker() {
  const router = useRouter();

  useEffect(() => {
    const capture = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[href*='/looks/']");
      if (!link) return;
      const href = link.getAttribute("href") ?? "";
      if (/\/looks\/[^/]+\/edit/.test(href)) return;
      captureLookOrigin({
        pathname: window.location.pathname,
        search: window.location.search,
        hash: window.location.hash,
        tileId: tileIdFromEvent(event),
        scroll: readSurfaceScroll(),
      });
    };
    document.addEventListener("pointerdown", capture, true);
    document.addEventListener("click", capture, true);

    const unsub = router.history.subscribe(({ action, location }) => {
      const nextPath = location.pathname;
      if (action.type === "PUSH" && isLookDetailPath(nextPath) && !readLookOrigin()) {
        const previous = router.history.location;
        if (!isLookDetailPath(previous.pathname) || previous.search !== location.search) {
          captureLookOrigin({
            pathname: previous.pathname,
            search: typeof previous.search === "string" ? previous.search : window.location.search,
            hash: previous.hash ?? "",
            scroll: readSurfaceScroll(),
          });
        }
      }
      if (action.type === "BACK" || action.type === "FORWARD" || action.type === "GO") {
        if (isLookRestorePending() || readLookOrigin()) {
          consumeLookRestore();
          restoreSoon();
        }
      }
    });

    const onPop = () => {
      if (isLookRestorePending() || readLookOrigin()) {
        consumeLookRestore();
        restoreSoon();
      }
    };
    window.addEventListener("popstate", onPop);

    return () => {
      document.removeEventListener("pointerdown", capture, true);
      document.removeEventListener("click", capture, true);
      window.removeEventListener("popstate", onPop);
      unsub();
    };
  }, [router]);

  return null;
}
