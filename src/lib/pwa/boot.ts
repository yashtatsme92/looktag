import { RESERVED_HANDLE_LIST, STATIC_ROOT_PATHS, isCreatorHandlePath } from "../looks/handle.ts";

export const BOOT_SKIP_KEY = "looktag-boot-v1";
export const BOOT_REPLAY_EVENT = "looktag:replay-boot";
export const BOOT_FEED_READY_EVENT = "looktag:feed-ready";
export const BOOT_ROUTE_READY_EVENT = "looktag:route-ready";
export const BOOT_STATIC_FINISH_EVENT = "looktag:finish-boot";
export const BOOT_MIN_ANIMATION_MS = 1250;
export const BOOT_MAX_WAIT_MS = 10_000;
export const BOOT_CROSSFADE_MS = 150;

export function isSharePath(pathname: string): boolean {
  let path = pathname.split(/[?#]/)[0] ?? pathname;
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  try {
    path = decodeURIComponent(path);
  } catch {
    // keep the raw path
  }
  if (/^\/looks\/[^/]+$/.test(path)) return true;
  if (/^\/echo\/[^/]+$/.test(path)) return true;
  if (/^\/creators\/[^/]+$/.test(path)) return true;
  if (isCreatorHandlePath(path)) return true;
  if (/^\/houses\/[^/]+\/[^/]+$/.test(path)) return true;
  if (/^\/houses\/[^/]+$/.test(path)) return true;
  return false;
}

/** Same check as isSharePath, inlined before hydration so the splash skips share URLs. */
export function earlySharePathExpression(): string {
  const reserved = JSON.stringify(RESERVED_HANDLE_LIST);
  const blocked = JSON.stringify(STATIC_ROOT_PATHS);
  return `(function(p){var path=p.split(/[?#]/)[0]||p;if(path.length>1&&path.endsWith("/"))path=path.slice(0,-1);try{path=decodeURIComponent(path)}catch(e){}if(/^\\/looks\\/[^/]+$/.test(path)||/^\\/echo\\/[^/]+$/.test(path)||/^\\/creators\\/[^/]+$/.test(path)||/^\\/houses\\/[^/]+\\/[^/]+$/.test(path)||/^\\/houses\\/[^/]+$/.test(path))return true;if(/^\\/@[^/]+$/.test(path))return true;var m=/^\\/([^/]+)$/.exec(path);if(!m)return false;var h=(m[1]||"").toLowerCase();if(${blocked}.indexOf("/"+h)>=0)return false;if(h==="editorial")return true;if(h.length<3||h.length>24||!/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/.test(h))return false;if(h.indexOf(".php")>=0)return false;var flat=h.replace(/[._-]/g,"");var reserved=${reserved};if(reserved.indexOf(h)>=0||reserved.indexOf(flat)>=0)return false;if(/(fuck|shit|cunt|nigger|faggot)/.test(flat))return false;return true})(p)`;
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
