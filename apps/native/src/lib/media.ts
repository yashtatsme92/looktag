type LookImages = {
  feed?: string;
  card?: string;
  detail?: string;
  jpeg?: { feed?: string; card?: string; detail?: string };
};

export function absoluteMediaUrl(baseUrl: string, src: string): string {
  const value = src.trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("//")) return `https:${value}`;
  const root = baseUrl.replace(/\/$/, "");
  return value.startsWith("/") ? `${root}${value}` : `${root}/${value}`;
}

export function feedImageUrl(baseUrl: string, look: { imageSrc: string; images?: LookImages }): string {
  const images = look.images;
  const src =
    images?.feed || images?.jpeg?.feed || images?.card || images?.jpeg?.card || look.imageSrc;
  return absoluteMediaUrl(baseUrl, src);
}

export function detailImageUrl(baseUrl: string, look: { imageSrc: string; images?: LookImages }): string {
  const images = look.images;
  const src =
    images?.detail || images?.jpeg?.detail || images?.card || images?.jpeg?.card || look.imageSrc;
  return absoluteMediaUrl(baseUrl, src);
}
