/** Public website and Instagram username for a creator profile. No network. */

export type ParsedField = { ok: true; value: string } | { ok: false; error: string };

const LINK_ERROR = "Use a full https:// link";
const INSTAGRAM_ERROR = "Use an Instagram username, like @maya";

function rejectLink(): ParsedField {
  return { ok: false, error: LINK_ERROR };
}

/** Trim, upgrade a bare host to https, and accept only a public https URL. */
export function parseProfileLink(raw: string): ParsedField {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: "" };
  if (trimmed.length > 200) return rejectLink();
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return rejectLink();
  }
  if (url.protocol !== "https:") return rejectLink();
  if (url.username || url.password) return rejectLink();
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return rejectLink();
  if (host.startsWith("[") || host.includes(":")) return rejectLink();
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return rejectLink();
  url.hash = "";
  return { ok: true, value: url.toString() };
}

/** Domain only, or domain + a short path. Never the scheme, query, or hash. */
export function profileLinkLabel(href: string): string {
  try {
    const url = new URL(href);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();
    const path = url.pathname.replace(/\/$/, "");
    if (!path || path === "/") return host;
    const withPath = `${host}${path}`;
    return withPath.length <= 24 ? withPath : host;
  } catch {
    return "";
  }
}

/** Empty is allowed. Otherwise a single Instagram username, not a post URL. */
export function parseInstagramHandle(raw: string): ParsedField {
  let value = raw.trim();
  if (!value) return { ok: true, value: "" };
  value = value.replace(/^@+/, "");
  const fromUrl = value.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([A-Za-z0-9._]+)\/?$/i);
  if (fromUrl?.[1]) value = fromUrl[1];
  value = value.toLowerCase();
  if (
    value.length > 30 ||
    !/^[a-z0-9._]+$/.test(value) ||
    value.startsWith(".") ||
    value.endsWith(".") ||
    value.includes("..")
  ) {
    return { ok: false, error: INSTAGRAM_ERROR };
  }
  return { ok: true, value };
}

export function instagramHref(handle: string): string {
  return `https://www.instagram.com/${encodeURIComponent(handle)}/`;
}
