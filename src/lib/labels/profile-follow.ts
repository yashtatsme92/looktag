export function pendingHouseFollowId(id: string): string {
  return `house:${id}`;
}

const houseRevisions = new Map<string, number>();
let nextHouseRevision = 0;

export function markHouseFollowChanged(id: string): void {
  houseRevisions.set(id, ++nextHouseRevision);
}

export function houseFollowRevision(id: string): number {
  return houseRevisions.get(id) ?? 0;
}

export function clearHouseFollowRevision(id: string, revision: number): void {
  if (houseRevisions.get(id) === revision) houseRevisions.delete(id);
}

export function houseFollowerCount<T extends { followerCount?: number }>(
  snapshot: T | null,
  change: { snapshot: T | null; delta: number },
): number | undefined {
  if (snapshot?.followerCount === undefined) return undefined;
  return Math.max(0, snapshot.followerCount + (change.snapshot === snapshot ? change.delta : 0));
}

export async function optimisticHouseFollow(
  wasFollowing: boolean,
  adjust: (delta: number) => void,
  toggle: () => Promise<boolean>,
  optimistic = true,
): Promise<boolean> {
  const delta = wasFollowing ? -1 : 1;
  if (optimistic) adjust(delta);
  try {
    const following = await toggle();
    if (!optimistic) adjust(delta);
    return following;
  } catch (error) {
    if (optimistic) adjust(-delta);
    throw error;
  }
}
