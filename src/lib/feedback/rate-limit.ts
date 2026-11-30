const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const HOUR_CAP = 5;
const DAY_CAP = 20;
const GLOBAL_CAP = 200;

export type LimitReason = "hour" | "day" | "global";

function prune(times: number[], windowMs: number, at: number): number[] {
  return times.filter((stamp) => at - stamp < windowMs);
}

/**
 * In-memory caps only. The IP is a map key and is never written to the database
 * or the email. 5 an hour for the signed-in user, or for the IP when signed out.
 * 20 a day per IP. 200 a day for the whole app.
 */
export function createFeedbackLimiter() {
  const userHour = new Map<string, number[]>();
  const ipHour = new Map<string, number[]>();
  const ipDay = new Map<string, number[]>();
  let globalDay: number[] = [];
  let alerted = false;

  function check(input: { userId: string | null; ip: string; at: number }): { ok: true } | { ok: false; reason: LimitReason } {
    globalDay = prune(globalDay, DAY, input.at);
    if (globalDay.length < GLOBAL_CAP) alerted = false;
    if (globalDay.length >= GLOBAL_CAP) return { ok: false, reason: "global" };
    const ip = input.ip || "unknown";
    const day = prune(ipDay.get(ip) ?? [], DAY, input.at);
    ipDay.set(ip, day);
    if (day.length >= DAY_CAP) return { ok: false, reason: "day" };
    if (input.userId) {
      const hour = prune(userHour.get(input.userId) ?? [], HOUR, input.at);
      userHour.set(input.userId, hour);
      if (hour.length >= HOUR_CAP) return { ok: false, reason: "hour" };
    } else {
      const hour = prune(ipHour.get(ip) ?? [], HOUR, input.at);
      ipHour.set(ip, hour);
      if (hour.length >= HOUR_CAP) return { ok: false, reason: "hour" };
    }
    return { ok: true };
  }

  return {
    check,
    /** Call only after a row is stored. Logs once when the global cap is filled. */
    hit(input: { userId: string | null; ip: string; at: number }) {
      const ip = input.ip || "unknown";
      globalDay = prune(globalDay, DAY, input.at);
      globalDay.push(input.at);
      const day = prune(ipDay.get(ip) ?? [], DAY, input.at);
      day.push(input.at);
      ipDay.set(ip, day);
      if (input.userId) {
        const hour = prune(userHour.get(input.userId) ?? [], HOUR, input.at);
        hour.push(input.at);
        userHour.set(input.userId, hour);
      } else {
        const hour = prune(ipHour.get(ip) ?? [], HOUR, input.at);
        hour.push(input.at);
        ipHour.set(ip, hour);
      }
      if (globalDay.length >= GLOBAL_CAP && !alerted) {
        console.warn("[looktag] feedback global daily cap reached");
        alerted = true;
      }
    },
  };
}

export type FeedbackLimiter = ReturnType<typeof createFeedbackLimiter>;
