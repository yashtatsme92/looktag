export type FollowCountPhase = "optimistic" | "success" | "failure";
export type FollowCountChange = (delta: 1 | -1, phase: FollowCountPhase) => void;

export type FollowCountDeltas = { committed: number; pending: number };

export function updateFollowCountDeltas(current: FollowCountDeltas, delta: 1 | -1, phase: FollowCountPhase): FollowCountDeltas {
  if (phase === "optimistic") return { ...current, pending: delta };
  if (phase === "failure") return { ...current, pending: 0 };
  return { committed: current.committed + delta, pending: 0 };
}

export function refreshFollowCountDeltas(current: FollowCountDeltas): FollowCountDeltas {
  return { ...current, committed: 0 };
}

/** Pending guest follows affect public counts only after the server accepts them. */
export async function changeCreatorFollow(
  wasFollowing: boolean,
  resumed: boolean,
  toggle: () => Promise<boolean>,
  onCountChange?: FollowCountChange,
): Promise<boolean> {
  const delta = wasFollowing ? -1 : 1;
  if (!resumed) onCountChange?.(delta, "optimistic");
  try {
    const following = await toggle();
    onCountChange?.(delta, "success");
    return following;
  } catch (error) {
    if (!resumed) onCountChange?.(delta, "failure");
    throw error;
  }
}
