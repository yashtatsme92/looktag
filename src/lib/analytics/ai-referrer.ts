/** Hosts that count as an AI search referral. Matching is on the hostname, not a substring. */
export const AI_REFERRAL_HOSTS = [
  "chat.openai.com",
  "chatgpt.com",
  "perplexity.ai",
  "claude.ai",
  "gemini.google.com",
  "copilot.microsoft.com",
  "you.com",
] as const;

export const AI_REFERRAL_STORAGE_KEY = "lt_ai_referral";

const AI_HOST_SET = new Set<string>(AI_REFERRAL_HOSTS);

export type AiReferral = {
  source: string;
  landing_path: string;
  sent: boolean;
};

function hostnameOf(value: string): string {
  const raw = value.trim();
  if (!raw) return "";
  try {
    const url = new URL(raw.includes("://") ? raw : `https://${raw}`);
    return url.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** The listed host when the referrer or utm_source is that site. Otherwise null. */
export function matchAiSource(referrer: string, utmSource: string): string | null {
  const hosts = [hostnameOf(referrer), hostnameOf(utmSource)].filter(Boolean);
  for (const host of hosts) {
    if (AI_HOST_SET.has(host)) return host;
    for (const known of AI_REFERRAL_HOSTS) {
      if (host.endsWith(`.${known}`)) return known;
    }
  }
  return null;
}

export function landingPath(pathname: string): string {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (path.includes("..") || !/^\/[A-Za-z0-9._~/-]{0,180}$/.test(path)) return "/";
  return path;
}

type ReferralStorage = Pick<Storage, "getItem" | "setItem">;

export function readAiReferral(storage: Pick<Storage, "getItem">): AiReferral | null {
  const raw = storage.getItem(AI_REFERRAL_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AiReferral>;
    const source = typeof parsed.source === "string" ? parsed.source : "";
    const path = typeof parsed.landing_path === "string" ? parsed.landing_path : "";
    if (!source || !path) return null;
    return { source, landing_path: path, sent: parsed.sent === true };
  } catch {
    return null;
  }
}

/** Remember the first AI landing in this tab. Later calls do not overwrite it. */
export function rememberAiReferral(input: {
  referrer: string;
  utmSource: string;
  pathname: string;
  storage: ReferralStorage;
}): AiReferral | null {
  if (input.storage.getItem(AI_REFERRAL_STORAGE_KEY)) return null;
  const source = matchAiSource(input.referrer, input.utmSource);
  if (!source) return null;
  const row: AiReferral = { source, landing_path: landingPath(input.pathname), sent: false };
  input.storage.setItem(AI_REFERRAL_STORAGE_KEY, JSON.stringify(row));
  return row;
}
