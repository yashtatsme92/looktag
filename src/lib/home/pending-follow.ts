export const PENDING_FOLLOW_KEY = "looktag-pending-follow-v1";

type StoreLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function session(): StoreLike | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

export function rememberPendingFollow(id: string, store: StoreLike | null = session()) {
  try {
    store?.setItem(PENDING_FOLLOW_KEY, id);
  } catch {
    // private mode
  }
}

export function clearPendingFollow(store: StoreLike | null = session()) {
  try {
    store?.removeItem(PENDING_FOLLOW_KEY);
  } catch {
    // private mode
  }
}

export function takePendingFollow(id: string, store: StoreLike | null = session()): boolean {
  try {
    if (!id || store?.getItem(PENDING_FOLLOW_KEY) !== id) return false;
    store.removeItem(PENDING_FOLLOW_KEY);
    return true;
  } catch {
    return false;
  }
}
