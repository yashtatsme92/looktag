export function parseUsernameCooldown(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const days = Number(value);
  return Number.isSafeInteger(days) && days >= 0 && days <= 90 ? days : null;
}
