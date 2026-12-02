function numericPrice(price: string): number | null {
  const cleaned = price.replace(/[^0-9.,]/g, "").replace(",", ".");
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  return Number.isNaN(n) ? null : n;
}

/** Numeric amount used by offer sorting. Unpriced text is zero. */
export function parsePrice(price: string): number {
  return numericPrice(price) ?? 0;
}
