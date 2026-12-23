import type { Look } from "./types";

/**
 * The look page trusts the loader. A missing server look is not-found even
 * when the client store still holds a bundled or stale copy.
 */
export function resolveLookPageLook(
  lookId: string,
  ssrLook: Look | null | undefined,
  lookFromStore: Look | undefined,
): Look | undefined {
  if (!ssrLook || ssrLook.id !== lookId) return undefined;
  if (
    (ssrLook.images?.original && !lookFromStore?.images?.original) ||
    (ssrLook.creatorHandle && !lookFromStore?.creatorHandle)
  ) {
    return ssrLook;
  }
  return lookFromStore ?? ssrLook;
}
