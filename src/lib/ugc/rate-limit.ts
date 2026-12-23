const HOUR = 60 * 60 * 1000;
const HOUR_CAP = 10;

function prune(times: number[], at: number): number[] {
  return times.filter((stamp) => at - stamp < HOUR);
}

/** In-memory cap: 10 reports an hour per signed-in user. */
export function createReportLimiter() {
  const userHour = new Map<string, number[]>();

  return {
    check(input: { userId: string; at: number }): { ok: true } | { ok: false } {
      const hour = prune(userHour.get(input.userId) ?? [], input.at);
      userHour.set(input.userId, hour);
      if (hour.length >= HOUR_CAP) return { ok: false };
      return { ok: true };
    },
    hit(input: { userId: string; at: number }) {
      const hour = prune(userHour.get(input.userId) ?? [], input.at);
      hour.push(input.at);
      userHour.set(input.userId, hour);
    },
  };
}

export type ReportLimiter = ReturnType<typeof createReportLimiter>;
