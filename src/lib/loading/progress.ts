/** Clamp a progress report to a whole percent from 0 to 100. */
export function progressNow(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** Reports never go backwards and never repeat the same percent. */
export function createProgressReporter(onProgress?: (percent: number) => void) {
  let last = -1;
  return (value: number) => {
    const next = Math.max(last, progressNow(value));
    if (next === last) return;
    last = next;
    onProgress?.(next);
  };
}
