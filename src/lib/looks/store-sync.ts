import type { Look } from "./types";

function sortLooks(looks: Look[]): Look[] {
  return [...looks].sort((a, b) => b.createdAt - a.createdAt);
}

/** Replace the client list with the server list. Bundled looks never survive. */
export function applyLooks(serverLooks: Look[]): Look[] {
  return sortLooks(serverLooks);
}

/**
 * Refresh keeps the current list when the server returns nothing, and never
 * restores bundled looks. A non-empty server list replaces the store.
 */
export function looksAfterRefresh(serverLooks: Look[], current: Look[]): Look[] {
  if (serverLooks.length === 0) return current;
  return applyLooks(serverLooks);
}
