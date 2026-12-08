import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { useLayoutEffect, useRef } from "react";
import { parseLookEchoTrail } from "@/lib/home/echo";
import { inAppHistoryIndex } from "@/lib/nav/back";

const SCROLL_KEY = "looktag-look-scroll:";
const LANE_KEY = "looktag-lane-scroll:";
const RETURN_KEY = "looktag-lane-return:";

function storage() {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** Phone look detail scrolls inside the plate. Wider layouts scroll the document. */
export function readLookScroll(): number {
  if (typeof document === "undefined") return 0;
  const plate = document.querySelector<HTMLElement>(".look-plate");
  if (plate && getComputedStyle(plate).overflowY === "auto") return plate.scrollTop;
  return window.scrollY;
}

export function writeLookScroll(value: number) {
  if (typeof document === "undefined") return;
  const plate = document.querySelector<HTMLElement>(".look-plate");
  if (plate && getComputedStyle(plate).overflowY === "auto") {
    plate.scrollTop = value;
    return;
  }
  window.scrollTo(0, value);
}

/**
 * Look-detail Echo lives in the URL (`?echo=1&trail=`).
 * Opening pushes a history entry. Refinements replace that entry, so browser Back
 * leaves the lane instead of undoing a chip. A tile keeps the entry so Back returns to it.
 */
export function useLookEcho(lookId: string) {
  const search = useSearch({ from: "/looks/$lookId" });
  const navigate = useNavigate();
  const router = useRouter();
  const open = search.echo === 1;
  const trail = parseLookEchoTrail(search.trail);
  const echoRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const wasOpen = useRef(false);

  useLayoutEffect(() => {
    const box = storage();
    if (open && !wasOpen.current) {
      const returning = box?.getItem(RETURN_KEY + lookId) === "1";
      if (returning) {
        box?.removeItem(RETURN_KEY + lookId);
        const y = Number(box?.getItem(LANE_KEY + lookId));
        if (Number.isFinite(y)) writeLookScroll(y);
      } else {
        panelRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
        headingRef.current?.focus();
      }
    }
    if (!open && wasOpen.current) {
      const y = Number(box?.getItem(SCROLL_KEY + lookId));
      if (Number.isFinite(y)) writeLookScroll(y);
      echoRef.current?.focus();
    }
    wasOpen.current = open;
  }, [lookId, open]);

  function openLane() {
    const box = storage();
    box?.setItem(SCROLL_KEY + lookId, String(readLookScroll()));
    box?.removeItem(RETURN_KEY + lookId);
    void navigate({
      to: "/looks/$lookId",
      params: { lookId },
      search: { echo: 1 },
      replace: false,
      resetScroll: false,
    });
  }

  function setTrail(next: string[]) {
    void navigate({
      to: "/looks/$lookId",
      params: { lookId },
      search: next.length ? { echo: 1, trail: next.join("|") } : { echo: 1 },
      replace: true,
      resetScroll: false,
    });
  }

  function closeLane() {
    const index = inAppHistoryIndex(typeof window === "undefined" ? null : window.history.state);
    if (index !== null && index > 0) {
      router.history.back();
      return;
    }
    // A reload or deep link has no in-app history. Back goes Home, For you, at the top (#94).
    void navigate({ to: "/", resetScroll: true });
  }

  function rememberLaneScroll() {
    storage()?.setItem(LANE_KEY + lookId, String(readLookScroll()));
    storage()?.setItem(RETURN_KEY + lookId, "1");
  }

  return { open, trail, echoRef, headingRef, panelRef, openLane, setTrail, closeLane, rememberLaneScroll };
}
