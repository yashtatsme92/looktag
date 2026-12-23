import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useLayoutEffect, useRef } from "react";
import { parseLookEchoSearch, parseLookEchoTrail } from "@/lib/home/echo";
import { isEchoOriginPath } from "@/lib/nav/back";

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

/** Escape closes the lane only. A sheet or dialog already on top keeps the key. */
export function escapeClosesLane(event: KeyboardEvent): boolean {
  if (event.key !== "Escape" || event.defaultPrevented) return false;
  if (document.querySelector("[role='dialog'], [role='alertdialog']")) return false;
  return true;
}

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
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const rawSearch = useRouterState({ select: (state) => state.location.search });
  const searchRecord = rawSearch && typeof rawSearch === "object" ? (rawSearch as { echo?: unknown; trail?: unknown }) : {};
  const search = parseLookEchoSearch(searchRecord);
  const navigate = useNavigate();
  const onEchoRoute = isEchoOriginPath(pathname);
  const open = onEchoRoute || search.echo === 1;
  const trail = parseLookEchoTrail(typeof searchRecord.trail === "string" ? searchRecord.trail : search.trail);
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
        headingRef.current?.focus({ preventScroll: true });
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
      to: onEchoRoute ? "/echo/$lookId" : "/looks/$lookId",
      params: { lookId },
      search: { echo: 1 },
      replace: false,
      resetScroll: false,
    });
  }

  function setTrail(next: string[]) {
    void navigate({
      to: onEchoRoute ? "/echo/$lookId" : "/looks/$lookId",
      params: { lookId },
      search: next.length ? { echo: 1, trail: next.join("|") } : { echo: 1 },
      replace: true,
      resetScroll: false,
    });
  }

  function closeLane() {
    void navigate({
      to: "/looks/$lookId",
      params: { lookId },
      search: {},
      replace: true,
      resetScroll: false,
    });
  }

  function rememberLaneScroll() {
    storage()?.setItem(LANE_KEY + lookId, String(readLookScroll()));
    storage()?.setItem(RETURN_KEY + lookId, "1");
  }

  return { open, trail, echoRef, headingRef, panelRef, openLane, setTrail, closeLane, rememberLaneScroll };
}
