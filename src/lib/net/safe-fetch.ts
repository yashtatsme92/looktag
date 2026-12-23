/**
 * SSRF-safe HTML fetcher for shop pages.
 *
 * HTTPS only. Blocks localhost, private, link-local, and metadata addresses
 * (IPv4 and IPv6), including addresses returned by DNS. Redirects are followed
 * manually and re-validated (at most 3). Responses must be HTML and at most
 * 512 KB. The whole operation has a hard 3s timeout.
 */

import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

export const SAFE_FETCH_TIMEOUT_MS = 3_000;
export const SAFE_FETCH_MAX_BYTES = 512 * 1024;
export const SAFE_FETCH_MAX_REDIRECTS = 3;

const HTML_TYPES = /^(text\/html|application\/xhtml\+xml)\b/i;
const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".lan", ".home", ".corp"];
const BLOCKED_HOSTS = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
]);

export type SafeFetchCode =
  | "invalid_url"
  | "https_only"
  | "blocked_host"
  | "blocked_ip"
  | "dns_failed"
  | "too_many_redirects"
  | "not_html"
  | "too_large"
  | "http_error"
  | "timeout"
  | "network_error";

export class SafeFetchError extends Error {
  readonly code: SafeFetchCode;
  readonly status?: number;
  constructor(code: SafeFetchCode, message: string, status?: number) {
    super(message);
    this.name = code === "timeout" ? "TimeoutError" : "SafeFetchError";
    this.code = code;
    this.status = status;
  }
}

export type SafeFetchLookup = (hostname: string) => Promise<string[]>;

export type SafeFetchOptions = {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  headers?: Record<string, string>;
  fetch?: typeof fetch;
  lookup?: SafeFetchLookup;
  signal?: AbortSignal;
};

export type SafeFetchHtmlResult = {
  url: string;
  status: number;
  contentType: string;
  html: string;
};

const DEFAULT_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml",
};

export async function defaultLookup(hostname: string): Promise<string[]> {
  const rows = await dnsLookup(hostname, { all: true, verbatim: true });
  return rows.map((row) => row.address);
}

function stripBrackets(host: string): string {
  return host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
}

function stripZone(ip: string): string {
  const zone = ip.indexOf("%");
  return zone === -1 ? ip : ip.slice(0, zone);
}

function parseIpv4(ip: string): [number, number, number, number] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((part) => {
    if (!/^\d{1,3}$/.test(part)) return Number.NaN;
    return Number(part);
  });
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return nums as [number, number, number, number];
}

function ipv4ToInt(octets: [number, number, number, number]): number {
  return ((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0;
}

function ipv4InCidr(octets: [number, number, number, number], base: string, bits: number): boolean {
  const parsed = parseIpv4(base);
  if (!parsed) return false;
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(octets) & mask) === (ipv4ToInt(parsed) & mask);
}

function expandIpv6(ip: string): number[] | null {
  const clean = stripZone(ip).toLowerCase();
  if (clean.includes(".")) {
    const lastColon = clean.lastIndexOf(":");
    if (lastColon === -1) return null;
    const v4 = parseIpv4(clean.slice(lastColon + 1));
    if (!v4) return null;
    const head = clean.slice(0, lastColon);
    const mapped = `${head}:${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
    return expandIpv6(mapped);
  }
  const halves = clean.split("::");
  if (halves.length > 2) return null;
  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const parts = side.split(":");
    const out: number[] = [];
    for (const part of parts) {
      if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
      out.push(Number.parseInt(part, 16));
    }
    return out;
  };
  const left = parseSide(halves[0] ?? "");
  const right = halves.length === 2 ? parseSide(halves[1] ?? "") : [];
  if (!left || !right) return null;
  if (halves.length === 1) return left.length === 8 ? left : null;
  const fill = 8 - left.length - right.length;
  if (fill < 0) return null;
  return [...left, ...Array.from({ length: fill }, () => 0), ...right];
}

function ipv4FromMapped(groups: number[]): [number, number, number, number] | null {
  const firstFiveZero = groups.slice(0, 5).every((g) => g === 0);
  if (!firstFiveZero) return null;
  if (groups[5] !== 0xffff && groups[5] !== 0) return null;
  if (groups[5] === 0 && groups[6] === 0 && groups[7] <= 1) return null;
  return [(groups[6] >> 8) & 0xff, groups[6] & 0xff, (groups[7] >> 8) & 0xff, groups[7] & 0xff];
}

function isBlockedIpv4(octets: [number, number, number, number]): boolean {
  return (
    ipv4InCidr(octets, "0.0.0.0", 8) ||
    ipv4InCidr(octets, "10.0.0.0", 8) ||
    ipv4InCidr(octets, "100.64.0.0", 10) ||
    ipv4InCidr(octets, "127.0.0.0", 8) ||
    ipv4InCidr(octets, "169.254.0.0", 16) ||
    ipv4InCidr(octets, "172.16.0.0", 12) ||
    ipv4InCidr(octets, "192.0.0.0", 24) ||
    ipv4InCidr(octets, "192.168.0.0", 16) ||
    ipv4InCidr(octets, "198.18.0.0", 15) ||
    ipv4InCidr(octets, "224.0.0.0", 4) ||
    ipv4InCidr(octets, "240.0.0.0", 4)
  );
}

function isBlockedIpv6(groups: number[]): boolean {
  if (groups.every((g) => g === 0)) return true;
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return true;
  const mapped = ipv4FromMapped(groups);
  if (mapped) return isBlockedIpv4(mapped);
  const first = groups[0] ?? 0;
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((first & 0xff00) === 0xff00) return true; // multicast
  if (first === 0x2001 && groups[1] === 0x0db8) return true; // documentation
  // NAT64 well-known prefix 64:ff9b::/96 — check the embedded IPv4.
  if (first === 0x0064 && groups[1] === 0xff9b && groups.slice(2, 6).every((g) => g === 0)) {
    return isBlockedIpv4([
      (groups[6] >> 8) & 0xff,
      groups[6] & 0xff,
      (groups[7] >> 8) & 0xff,
      groups[7] & 0xff,
    ]);
  }
  return false;
}

/** True when `ip` is loopback, private, link-local, metadata, or otherwise non-public. */
export function isBlockedIp(ip: string): boolean {
  const value = stripZone(stripBrackets(ip.trim()));
  const version = isIP(value);
  if (version === 4) {
    const octets = parseIpv4(value);
    return !octets || isBlockedIpv4(octets);
  }
  if (version === 6) {
    const groups = expandIpv6(value);
    return !groups || isBlockedIpv6(groups);
  }
  return true;
}

function decodeDottedOrIntHost(hostname: string): string | null {
  if (/^\d+$/.test(hostname)) {
    const n = Number(hostname);
    if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) return null;
    return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff].join(".");
  }
  if (/^0x[0-9a-f]+$/i.test(hostname)) {
    const n = Number.parseInt(hostname, 16);
    if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) return null;
    return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff].join(".");
  }
  return null;
}

export function hostnameIsBlocked(hostname: string): boolean {
  const host = stripBrackets(hostname.trim().toLowerCase()).replace(/\.$/, "");
  if (!host) return true;
  if (BLOCKED_HOSTS.has(host)) return true;
  if (BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) return true;
  const encoded = decodeDottedOrIntHost(host);
  if (encoded) return isBlockedIp(encoded);
  if (isIP(host)) return isBlockedIp(host);
  return false;
}

export function parseHttpsUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SafeFetchError("invalid_url", "Invalid URL");
  }
  if (url.protocol !== "https:") {
    throw new SafeFetchError("https_only", "Only https URLs are allowed");
  }
  if (url.username || url.password) {
    throw new SafeFetchError("blocked_host", "URL credentials are not allowed");
  }
  return url;
}

export async function assertPublicHttpsUrl(
  raw: string | URL,
  lookup: SafeFetchLookup = defaultLookup,
): Promise<URL> {
  const url = typeof raw === "string" ? parseHttpsUrl(raw) : raw;
  if (url.protocol !== "https:") {
    throw new SafeFetchError("https_only", "Only https URLs are allowed");
  }
  const hostname = stripBrackets(url.hostname);
  if (hostnameIsBlocked(hostname)) {
    throw new SafeFetchError("blocked_host", "Host is not allowed");
  }
  if (isIP(hostname)) {
    if (isBlockedIp(hostname)) throw new SafeFetchError("blocked_ip", "IP is not allowed");
    return url;
  }
  let addresses: string[];
  try {
    addresses = await lookup(hostname);
  } catch {
    throw new SafeFetchError("dns_failed", "DNS lookup failed");
  }
  if (!addresses.length) throw new SafeFetchError("dns_failed", "DNS lookup failed");
  for (const address of addresses) {
    if (isBlockedIp(address)) throw new SafeFetchError("blocked_ip", "Resolved IP is not allowed");
  }
  return url;
}

function isRedirect(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

function timeoutSignal(timeoutMs: number, extra?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  if (!extra) return timeout;
  return AbortSignal.any([timeout, extra]);
}

function isTimeout(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String((error as { name?: unknown }).name ?? "") : "";
  if (name === "TimeoutError" || name === "AbortError") return true;
  const message = error instanceof Error ? error.message : "";
  return /timeout|timed out|aborted/i.test(message);
}

async function readCappedBody(response: Response, maxBytes: number): Promise<string> {
  const declared = Number(response.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new SafeFetchError("too_large", "Response exceeds size cap");
  }
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      throw new SafeFetchError("too_large", "Response exceeds size cap");
    }
    return text;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new SafeFetchError("too_large", "Response exceeds size cap");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof SafeFetchError) throw error;
    throw error;
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString("utf8");
}

/**
 * Fetch an HTML document from a public HTTPS URL.
 * Throws {@link SafeFetchError} when the URL, redirect, type, size, or time is unsafe.
 */
export async function safeFetchHtml(
  rawUrl: string,
  options: SafeFetchOptions = {},
): Promise<SafeFetchHtmlResult> {
  const timeoutMs = options.timeoutMs ?? SAFE_FETCH_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? SAFE_FETCH_MAX_BYTES;
  const maxRedirects = options.maxRedirects ?? SAFE_FETCH_MAX_REDIRECTS;
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const lookup = options.lookup ?? defaultLookup;
  const signal = timeoutSignal(timeoutMs, options.signal);
  const started = Date.now();

  let current = parseHttpsUrl(rawUrl);
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    if (Date.now() - started >= timeoutMs) {
      throw new SafeFetchError("timeout", "The operation timed out");
    }
    current = await assertPublicHttpsUrl(current, lookup);
    let response: Response;
    try {
      response = await fetchImpl(current.toString(), {
        method: "GET",
        redirect: "manual",
        signal,
        headers: { ...DEFAULT_HEADERS, ...options.headers },
      });
    } catch (error) {
      if (isTimeout(error)) throw new SafeFetchError("timeout", "The operation timed out");
      throw new SafeFetchError("network_error", "Fetch failed");
    }

    if (isRedirect(response.status)) {
      if (hop === maxRedirects) {
        throw new SafeFetchError("too_many_redirects", "Too many redirects");
      }
      const location = response.headers.get("location");
      if (!location) throw new SafeFetchError("invalid_url", "Redirect missing Location");
      try {
        current = parseHttpsUrl(new URL(location, current).toString());
      } catch (error) {
        if (error instanceof SafeFetchError) throw error;
        throw new SafeFetchError("invalid_url", "Invalid redirect URL");
      }
      continue;
    }

    if (!response.ok) {
      throw new SafeFetchError("http_error", `HTTP ${response.status}`, response.status);
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (!HTML_TYPES.test(contentType)) {
      throw new SafeFetchError("not_html", "Response is not HTML");
    }
    const html = await readCappedBody(response, maxBytes);
    return { url: current.toString(), status: response.status, contentType, html };
  }
  throw new SafeFetchError("too_many_redirects", "Too many redirects");
}
