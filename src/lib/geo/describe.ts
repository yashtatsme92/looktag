/** Plain-language copy for looks and Houses. Uses only the fields it is given. */

function clean(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (/^(undefined|null)$/i.test(text)) return "";
  return text;
}

function withPeriod(text: string): string {
  const value = clean(text);
  if (!value) return "";
  return /[.!?]$/.test(value) ? value : `${value}.`;
}

function splitSentences(text: string): string[] {
  return withPeriod(text)
    .split(/(?<=[.!?])\s+/)
    .map((part) => clean(part))
    .filter(Boolean)
    .map((part) => withPeriod(part));
}

function humanList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function uniqueClean(values: readonly (string | null | undefined)[] | null | undefined, limit = 8): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values ?? []) {
    const text = clean(value);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= limit) break;
  }
  return out;
}

function atLeastTwo(parts: string[]): string {
  const sentences: string[] = [];
  for (const part of parts) {
    for (const sentence of splitSentences(part)) {
      if (/undefined/i.test(sentence)) continue;
      sentences.push(sentence);
    }
  }
  if (sentences.length === 0) {
    sentences.push("No further details are listed.");
  }
  if (sentences.length === 1) {
    sentences.push("No further details are listed.");
  }
  return sentences.join(" ");
}

export type LookPieceFact = { name?: string | null; brand?: string | null };

export function describeLook(input: {
  title?: string | null;
  caption?: string | null;
  creator?: string | null;
  house?: string | null;
  pieces?: readonly LookPieceFact[] | null;
  categories?: readonly (string | null | undefined)[] | null;
}): string {
  const title = clean(input.title);
  const creator = clean(input.creator);
  const caption = clean(input.caption);
  const house = clean(input.house);
  const parts: string[] = [];
  if (title && creator) parts.push(`${title} is a look by ${creator}.`);
  else if (title) parts.push(`${title} is a look on Looktag.`);
  else if (creator) parts.push(`This look is by ${creator}.`);
  else parts.push("This is a look on Looktag.");
  if (caption) parts.push(caption);
  if (house) parts.push(withPeriod(`The house is ${house}`));
  const pieces = uniqueClean(
    (input.pieces ?? []).map((piece) => {
      const name = clean(piece.name);
      const brand = clean(piece.brand);
      if (name && brand) return `${name} by ${brand}`;
      return name || brand;
    }),
  );
  if (pieces.length) parts.push(withPeriod(`The pieces are ${humanList(pieces)}`));
  const categories = uniqueClean(input.categories);
  if (categories.length) parts.push(withPeriod(`The categories listed are ${humanList(categories)}`));
  return atLeastTwo(parts);
}

export function describeHouse(input: {
  name?: string | null;
  bio?: string | null;
  city?: string | null;
  scouted?: boolean | null;
  categories?: readonly (string | null | undefined)[] | null;
  lines?: readonly (string | null | undefined)[] | null;
}): string {
  const name = clean(input.name);
  const city = clean(input.city);
  const bio = clean(input.bio);
  const parts: string[] = [];
  if (name && city) parts.push(`${name} is a fashion house in ${city}.`);
  else if (name) parts.push(`${name} is a fashion house on Looktag.`);
  else parts.push("This is a fashion house on Looktag.");
  if (bio) parts.push(bio);
  if (input.scouted === true && name) parts.push(withPeriod(`Looktag marks ${name} as Scouted`));
  const lines = uniqueClean(input.lines);
  if (lines.length) parts.push(withPeriod(`The lines are ${humanList(lines)}`));
  const categories = uniqueClean(input.categories);
  if (categories.length) parts.push(withPeriod(`The categories listed are ${humanList(categories)}`));
  return atLeastTwo(parts);
}
