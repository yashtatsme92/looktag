/** Pixel breakpoints, matching the skeleton-grid media queries (1024px / 1280px). */
export function getSkeletonGridColumns(width: number): 2 | 3 | 4 {
  if (width >= 1280) return 4;
  if (width >= 1024) return 3;
  return 2;
}

/**
 * Following skeletons match the mix already in hand. Zero means the empty
 * line is the final layout, so a placeholder grid would jump when it left.
 */
export function followingSkeletonCount(knownCount: number): number {
  if (!Number.isFinite(knownCount) || knownCount <= 0) return 0;
  return Math.floor(knownCount);
}
