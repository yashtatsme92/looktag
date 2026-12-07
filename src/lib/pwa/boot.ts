export const BOOT_SKIP_KEY = "looktag-boot-v1";
export const BOOT_REPLAY_EVENT = "looktag:replay-boot";
export const BOOT_FEED_READY_EVENT = "looktag:feed-ready";
export const BOOT_ROUTE_READY_EVENT = "looktag:route-ready";
export const BOOT_STATIC_FINISH_EVENT = "looktag:finish-boot";
export const BOOT_MIN_ANIMATION_MS = 1250;
export const BOOT_MAX_WAIT_MS = 10_000;
export const BOOT_CROSSFADE_MS = 150;

export function isSharePath(pathname: string): boolean {
  if (/^\/looks\/[^/]+$/.test(pathname)) return true;
  if (/^\/creators\/[^/]+$/.test(pathname)) return true;
  if (/^\/@[^/]+$/.test(pathname)) return true;
  if (/^\/houses\/[^/]+\/[^/]+$/.test(pathname)) return true;
  if (/^\/houses\/[^/]+$/.test(pathname)) return true;
  return false;
}

export function hasBootPlayed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(BOOT_SKIP_KEY) === "done";
  } catch {
    return false;
  }
}

export function markBootPlayed() {
  try {
    sessionStorage.setItem(BOOT_SKIP_KEY, "done");
  } catch {
    // private mode
  }
  if (typeof document !== "undefined") {
    document.documentElement.classList.add("boot-done");
  }
}

export function replayBootSplash() {
  try {
    sessionStorage.removeItem(BOOT_SKIP_KEY);
  } catch {
    // private mode
  }
  if (typeof document !== "undefined") {
    document.documentElement.classList.remove("boot-done");
  }
  window.dispatchEvent(new Event(BOOT_REPLAY_EVENT));
}
