export const FEEDBACK_TYPES = ["idea", "problem", "other"] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

export const FEEDBACK_SURFACES = ["phone", "tablet", "desktop", "pwa"] as const;
export type FeedbackSurface = (typeof FEEDBACK_SURFACES)[number];

export const FEEDBACK_TO_DEFAULT = "feedback@thelooktag.com";
export const FEEDBACK_MIN = 10;
export const FEEDBACK_MAX = 2000;
export const FEEDBACK_OPEN_MS = 3000;
export const FEEDBACK_URL_MAX = 3;

const TYPE_LABEL: Record<FeedbackType, string> = {
  idea: "Idea",
  problem: "Problem",
  other: "Other",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function feedbackRecipient(env: { FEEDBACK_TO?: string } = process.env): string {
  const value = (env.FEEDBACK_TO ?? "").trim();
  return EMAIL_RE.test(value) ? value : FEEDBACK_TO_DEFAULT;
}

/** Skip the provider only when feedback mail is explicitly off. Console remains the default. */
export function feedbackMailEnabled(env: { FEEDBACK_EMAIL?: string } = process.env): boolean {
  return (env.FEEDBACK_EMAIL ?? "").trim().toLowerCase() !== "off";
}

export function escapePlain(value: string): string {
  return value
    .replace(/&/g, "&" + "amp;")
    .replace(/</g, "&" + "lt;")
    .replace(/>/g, "&" + "gt;");
}

export function countUrls(message: string): number {
  return message.match(/(?:https?:\/\/|www\.)/gi)?.length ?? 0;
}

export function isFeedbackType(value: string): value is FeedbackType {
  return (FEEDBACK_TYPES as readonly string[]).includes(value);
}

export function isFeedbackSurface(value: string): value is FeedbackSurface {
  return (FEEDBACK_SURFACES as readonly string[]).includes(value);
}

export function cleanEmail(value: string): string | null {
  const text = value.trim().slice(0, 200);
  return EMAIL_RE.test(text) ? text : null;
}

export function cleanPage(value: string): string {
  const text = value.trim().slice(0, 2000);
  if (text.startsWith("/") && !text.startsWith("//")) return text;
  try {
    const url = new URL(text);
    if (url.protocol === "https:" || url.protocol === "http:") return url.toString().slice(0, 2000);
  } catch {
    return "";
  }
  return "";
}

export function cleanViewport(value: string): string {
  return /^\d{1,5}x\d{1,5}$/.test(value.trim()) ? value.trim() : "";
}

export function cleanLocale(value: string): string {
  const text = value.trim().slice(0, 35);
  return /^[\w.-]+$/.test(text) ? text : "";
}

export function cleanAgent(value: string): string {
  return value.replace(/[\r\n\0]/g, " ").trim().slice(0, 400);
}

export function feedbackSubject(type: FeedbackType, message: string): string {
  const preview = message.replace(/\s+/g, " ").trim().slice(0, 60);
  return `[Looktag feedback] ${TYPE_LABEL[type]}: ${preview}`;
}

export function feedbackBody(input: {
  type: FeedbackType;
  message: string;
  pageUrl: string;
  version: string;
  commit: string;
  surface: FeedbackSurface;
  userAgent: string;
  viewport: string;
  locale: string;
  utc: string;
  berlin: string;
  userId: string | null;
  username: string | null;
  replyEmail: string | null;
}): string {
  const lines = [
    `Type: ${TYPE_LABEL[input.type]}`,
    `Message: ${escapePlain(input.message)}`,
    `Page: ${escapePlain(input.pageUrl)}`,
    `Version: ${escapePlain(input.version)}`,
    `Commit: ${escapePlain(input.commit)}`,
    `Surface: ${input.surface}`,
    `User agent: ${escapePlain(input.userAgent)}`,
    `Viewport: ${input.viewport}`,
    `Locale: ${escapePlain(input.locale)}`,
    `Time (UTC): ${input.utc}`,
    `Time (Europe/Berlin): ${input.berlin}`,
    input.userId ? `From: @${escapePlain(input.username || "user")}` : "From: guest",
  ];
  if (input.userId) lines.push(`User id: ${escapePlain(input.userId)}`);
  else if (input.replyEmail) lines.push(`Reply email: ${escapePlain(input.replyEmail)}`);
  return lines.join("\n");
}

export function formatUtc(date: Date): string {
  return date.toISOString();
}

export function formatBerlin(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  }).format(date);
}

export type ParsedFeedback =
  | { kind: "ignore" }
  | { kind: "invalid" }
  | {
      kind: "ok";
      type: FeedbackType;
      message: string;
      replyEmail: string | null;
      pageUrl: string;
      surface: FeedbackSurface;
      viewport: string;
      locale: string;
    };

export function parseFeedback(
  raw: {
    type?: unknown;
    message?: unknown;
    replyEmail?: unknown;
    company?: unknown;
    pageUrl?: unknown;
    surface?: unknown;
    viewport?: unknown;
    locale?: unknown;
    openedAt?: unknown;
  },
  now: number,
): ParsedFeedback {
  const company = typeof raw.company === "string" ? raw.company.trim() : "";
  if (company) return { kind: "ignore" };
  const openedAt = typeof raw.openedAt === "number" && Number.isFinite(raw.openedAt) ? raw.openedAt : null;
  if (openedAt === null || openedAt > now + 60_000 || now - openedAt < FEEDBACK_OPEN_MS) return { kind: "ignore" };
  if (typeof raw.type !== "string" || !isFeedbackType(raw.type)) return { kind: "invalid" };
  if (typeof raw.message !== "string") return { kind: "invalid" };
  const message = raw.message.trim();
  if (message.length < FEEDBACK_MIN || message.length > FEEDBACK_MAX) return { kind: "invalid" };
  if (countUrls(message) > FEEDBACK_URL_MAX) return { kind: "invalid" };
  if (typeof raw.surface !== "string" || !isFeedbackSurface(raw.surface)) return { kind: "invalid" };
  const replyRaw = typeof raw.replyEmail === "string" ? raw.replyEmail.trim() : "";
  if (replyRaw && !cleanEmail(replyRaw)) return { kind: "invalid" };
  return {
    kind: "ok",
    type: raw.type,
    message,
    replyEmail: replyRaw ? cleanEmail(replyRaw) : null,
    pageUrl: cleanPage(typeof raw.pageUrl === "string" ? raw.pageUrl : ""),
    surface: raw.surface,
    viewport: cleanViewport(typeof raw.viewport === "string" ? raw.viewport : ""),
    locale: cleanLocale(typeof raw.locale === "string" ? raw.locale : ""),
  };
}
