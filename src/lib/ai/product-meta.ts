/**
 * Extract shop-page metadata for a pasted product link.
 *
 * Prefers JSON-LD `@type: Product`, then OpenGraph / Twitter / `<title>`.
 * Price fields are never copied into the result.
 */

import { hostnameOf } from "../looks/retailers.ts";
import { safeFetchHtml, type SafeFetchOptions } from "../net/safe-fetch.ts";

export type ProductMeta = {
  title: string | null;
  brand: string | null;
  canonicalUrl: string | null;
  retailerDomain: string | null;
};

const PRICE_KEY =
  /^(price|prices|lowprice|highprice|pricecurrency|pricevaliduntil|minprice|maxprice|offers|offer|amount|currency)$/i;

export function parseProductMeta(html: string, pageUrl: string): ProductMeta {
  const jsonLd = readJsonLdProduct(html);
  const title =
    cleanText(jsonLd?.title) ||
    metaContent(html, "og:title") ||
    metaContent(html, "twitter:title") ||
    titleTag(html);
  const brand =
    cleanText(jsonLd?.brand) ||
    metaContent(html, "product:brand") ||
    metaContent(html, "og:brand") ||
    metaContent(html, "og:site_name");
  const canonicalUrl =
    httpsUrl(jsonLd?.canonicalUrl, pageUrl) ||
    httpsUrl(linkCanonical(html), pageUrl) ||
    httpsUrl(metaContent(html, "og:url"), pageUrl) ||
    httpsUrl(pageUrl, pageUrl);
  const retailerDomain = hostnameOf(canonicalUrl || pageUrl) || null;
  return {
    title: title || null,
    brand: brand || null,
    canonicalUrl: canonicalUrl || null,
    retailerDomain,
  };
}

export async function fetchProductMeta(
  pageUrl: string,
  options?: Pick<SafeFetchOptions, "fetch" | "lookup" | "timeoutMs">,
): Promise<ProductMeta> {
  const fetched = await safeFetchHtml(pageUrl, options);
  return parseProductMeta(fetched.html, fetched.url);
}

export function metaHasPriceLeak(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (PRICE_KEY.test(key)) return true;
    if (metaHasPriceLeak(nested)) return true;
  }
  return false;
}

function cleanText(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = decodeEntities(value).replace(/\s+/g, " ").trim();
  return text ? text.slice(0, 300) : null;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function metaContent(html: string, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`, "i"),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    const text = cleanText(match?.[1]);
    if (text) return text;
  }
  return null;
}

function titleTag(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return cleanText(match?.[1]?.replace(/<[^>]+>/g, ""));
}

function linkCanonical(html: string): string | null {
  const match =
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) ||
    html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i);
  return match?.[1] ?? null;
}

function httpsUrl(raw: string | null | undefined, pageUrl: string): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  try {
    const url = new URL(value, pageUrl);
    if (url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function readJsonLdProduct(html: string): {
  title?: string;
  brand?: string;
  canonicalUrl?: string;
} | null {
  const scripts = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const block of scripts) {
    try {
      const found = findProduct(JSON.parse(block[1] ?? ""));
      if (found) return found;
    } catch {
      /* ignore broken JSON-LD */
    }
  }
  return null;
}

function findProduct(data: unknown): { title?: string; brand?: string; canonicalUrl?: string } | null {
  if (!data) return null;
  if (Array.isArray(data)) {
    for (const row of data) {
      const found = findProduct(row);
      if (found) return found;
    }
    return null;
  }
  if (typeof data !== "object") return null;
  const rec = data as Record<string, unknown>;
  if (isProductType(rec["@type"])) {
    return {
      title: stringField(rec.name) ?? stringField(rec.title),
      brand: brandField(rec.brand),
      canonicalUrl: stringField(rec.url) ?? httpsId(rec["@id"]),
    };
  }
  return findProduct(rec["@graph"]) ?? findProduct(rec.mainEntity);
}

function isProductType(value: unknown): boolean {
  const types = Array.isArray(value) ? value : [value];
  return types.some((entry) => {
    if (typeof entry !== "string") return false;
    const type = entry.trim();
    return type === "Product" || type.endsWith("/Product") || type.endsWith(":Product");
  });
}

function stringField(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  return undefined;
}

function httpsId(value: unknown): string | undefined {
  const text = stringField(value);
  if (text && /^https:\/\//i.test(text)) return text;
  return undefined;
}

function brandField(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (value && typeof value === "object") {
    return stringField((value as Record<string, unknown>).name);
  }
  return undefined;
}
