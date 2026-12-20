export function formatProfileCount(count: number): string {
  if (count < 10_000) return count.toLocaleString("en-US");
  const divisor = count < 999_950 ? 1_000 : 1_000_000;
  const suffix = divisor === 1_000 ? "k" : "M";
  return `${(Math.round(count / divisor * 10) / 10).toString()}${suffix}`;
}

export function profileCountLabel(count: number, label: "look" | "line" | "follower"): string {
  return count === 1 ? label : `${label}s`;
}
