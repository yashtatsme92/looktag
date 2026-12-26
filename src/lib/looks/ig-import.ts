/** Label for an admin caption chip. Brand and name, never a price or handle. */
export function chipLabel(chip: { brand: string; name: string }): string {
  if (chip.brand && chip.name) return `${chip.brand} ${chip.name}`;
  return chip.brand || chip.name || "Piece";
}
