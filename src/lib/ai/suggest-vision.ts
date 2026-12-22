import { COPY } from "../errors/copy.ts";
import { resolveRegion } from "../looks/region.ts";
import { describeImage } from "../providers/ai/index.ts";

const MAX_ITEMS = 3;
const ENGLISH_COUNTRIES = new Set(["US", "GB", "IN", "AU", "CA", "IE"]);

type VisionItem = {
  name: string;
  brand: string;
  x: number;
  y: number;
  searchQuery: string;
  queryLocal: string;
};

function promptRegion(country: string): { id: string; name: string; language: string } {
  const id = (country || "DE").trim().toUpperCase() || "DE";
  if (ENGLISH_COUNTRIES.has(id)) {
    const names: Record<string, string> = {
      US: "United States",
      GB: "United Kingdom",
      IN: "India",
      AU: "Australia",
      CA: "Canada",
      IE: "Ireland",
    };
    return { id, name: names[id] ?? id, language: "en" };
  }
  const region = resolveRegion(id);
  return { id: region.id, name: region.name, language: region.language };
}

/** Local query first for non-English countries, then the English query if it differs. */
export function pieceSearchQueries(
  item: { searchQuery: string; queryLocal?: string },
  country: string,
): string[] {
  const english = item.searchQuery.trim();
  const local = item.queryLocal?.trim() ?? "";
  const cc = (country || "DE").trim().toUpperCase();
  if (local && !ENGLISH_COUNTRIES.has(cc) && local.toLowerCase() !== english.toLowerCase()) {
    return english ? [local, english] : [local];
  }
  return english ? [english] : [];
}

/** Gemini sometimes returns a 0..1 fraction or a 0..1000 tenth instead of a 0..100 percent. */
export function normalizeGeminiCoordinate(value: number): number {
  if (!Number.isFinite(value)) return value;
  if (value > 0 && value <= 1) return value * 100;
  if (value > 100 && value <= 1000) return value / 10;
  return value;
}

export function clampPercent(value: number): number {
  const normalized = normalizeGeminiCoordinate(value);
  if (!Number.isFinite(normalized)) return 50;
  return Math.min(92, Math.max(8, Math.round(normalized)));
}

export async function readLookPhoto(
  apiKey: string,
  imageDataUrl: string,
  country = "DE",
): Promise<{ ok: true; items: VisionItem[] } | { ok: false; error: string }> {
  const region = promptRegion(country);
  const localRule =
    region.language === "en"
      ? `queryLocal must be "".`
      : `queryLocal: the same 3 to 5 tokens in ${region.language}, using local garment words for ${region.name}. No country name.`;
  const prompt = `You are tagging a fashion look photo so a shopper can buy each worn piece.
Return JSON only: {"pieces":[{"name":"","brand":"","query":"","queryLocal":"","x":50,"y":40}]}
Rules:
- Identify 2 to ${MAX_ITEMS} garments or accessories actually worn in the photo (coat, knit, bag, shoes, trousers, jewellery). Skip background furniture.
- name: short product name in English. brand: best guess or "".
- x is the percentage from the left edge of the image (0 to 100). y is the percentage from the top edge of the image (0 to 100). Aim at the center of each clothing piece. Keep x and y between 8 and 92.
- query: 3 to 5 English tokens — brand if visible, colour, and the garment noun. No quotes, no country name, no extra words.
- ${localRule}`;

  const result = await grokChat(apiKey, {
    max_tokens: 900,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "user",
        content: [
          { type: "image_url", image_url: { url: imageDataUrl, detail: "high" } },
          { type: "text", text: prompt },
        ],
      },
    ],
  });
  if (!result.ok) return result;
  const parsed = extractJson(result.text) as { items?: unknown; pieces?: unknown } | null;
  const rows = Array.isArray(parsed?.pieces)
    ? parsed.pieces
    : Array.isArray(parsed?.items)
      ? parsed.items
      : [];
  const items = rows
    .map((row) => asVisionItem(row))
    .filter((row): row is VisionItem => Boolean(row));
  if (items.length === 0) {
    return { ok: false, error: COPY.photoNoPieces };
  }
  return { ok: true, items };
}

export async function identifyPin(
  apiKey: string,
  imageDataUrl: string,
  x: number,
  y: number,
  hint: string,
): Promise<{ ok: true; item: VisionItem } | { ok: false; error: string }> {
  const hintLine = hint
    ? `The wearer labelled it "${hint}". Use that if it matches what you see at the pin.`
    : "No label was given — identify only from the photo.";
  const prompt = `A pin was placed on a fashion look photo at x=${Math.round(x)}%, y=${Math.round(y)}% (origin top-left of the image).
Identify ONLY the garment or accessory under that pin. Ignore everything else.
${hintLine}
Return JSON only: {"name":"","brand":"","x":${Math.round(x)},"y":${Math.round(y)},"searchQuery":""}
Rules:
- name: short English product name. brand: best guess or "".
- searchQuery: a buy-query for Germany (brand, colour, garment). No quotes.
- Do not invent other pieces.`;

  const result = await grokChat(apiKey, {
    max_tokens: 400,
    response_format: { type: "json_object" },
    singlePiece: true,
    messages: [
      {
        role: "user",
        content: [
          { type: "image_url", image_url: { url: imageDataUrl, detail: "high" } },
          { type: "text", text: prompt },
        ],
      },
    ],
  });
  if (!result.ok) return result;
  const parsed = extractJson(result.text);
  const item = asVisionItem(parsed);
  if (!item) {
    return { ok: false, error: COPY.pinUnknown };
  }
  return { ok: true, item };
}

export function asVisionItem(row: unknown): VisionItem | null {
  if (!row || typeof row !== "object") return null;
  const item = row as Record<string, unknown>;
  const name = typeof item.name === "string" ? item.name.trim() : "";
  if (!name) return null;
  return {
    name: name.slice(0, 80),
    brand: typeof item.brand === "string" ? item.brand.trim().slice(0, 40) : "",
    x: typeof item.x === "number" ? item.x : Number(item.x) || 50,
    y: typeof item.y === "number" ? item.y : Number(item.y) || 50,
    searchQuery: visionQuery(item, name),
    queryLocal: typeof item.queryLocal === "string" ? item.queryLocal.trim().slice(0, 140) : "",
  };
}

function visionQuery(item: Record<string, unknown>, name: string): string {
  const query =
    typeof item.query === "string" && item.query.trim()
      ? item.query
      : typeof item.searchQuery === "string"
        ? item.searchQuery
        : "";
  return query.trim() ? query.trim().slice(0, 140) : name;
}

export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced?.[1] ?? text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
}

export async function fetchText(url: string): Promise<string> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html",
      },
    });
    if (!response.ok) return "";
    return await response.text();
  } catch {
    return "";
  }
}

export async function grokChat(
  apiKey: string,
  body: Record<string, unknown>,
): Promise<{ ok: true; text: string; citations: string[] } | { ok: false; error: string }> {
  return describeImage(apiKey, body);
}
