import { feedbackOkSchema } from "@looktag/shared/feedback-api";
import { slugHandle } from "../../lib/looks/handle.ts";
import {
  feedbackBody,
  feedbackMailEnabled,
  feedbackRecipient,
  feedbackSubject,
  formatBerlin,
  formatUtc,
  parseFeedback,
  type FeedbackSurface,
  type FeedbackType,
} from "../../lib/feedback/message.ts";
import type { FeedbackLimiter } from "../../lib/feedback/rate-limit.ts";
import type { Sql } from "../../lib/providers/db/types.ts";
import type { OutboundEmail } from "../../lib/providers/email/types.ts";

export type FeedbackUser = { id: string; email: string | null };

export type FeedbackResult =
  | { status: "ok"; id: string; email: OutboundEmail | null }
  | { status: "ignored" }
  | { status: "invalid" }
  | { status: "limited" }
  | { status: "send_failed"; id: string };

export type FeedbackHttpBody =
  | { ok: true; emailed: boolean; stored: boolean }
  | { error: string; emailed?: boolean; stored?: boolean };

export type FeedbackHttpResult = { status: number; body: FeedbackHttpBody };

/** Map a submit result to the public JSON body. Spam drops stay 200 with emailed false. */
export function presentFeedback(result: FeedbackResult): FeedbackHttpResult {
  if (result.status === "invalid") return { status: 400, body: { error: "Invalid" } };
  if (result.status === "limited") return { status: 429, body: { error: "rate_limited" } };
  if (result.status === "send_failed") {
    return { status: 502, body: { error: "send_failed", emailed: false, stored: true } };
  }
  if (result.status === "ignored") {
    console.info("[feedback] ignored");
    return { status: 200, body: { ok: true, emailed: false, stored: false } };
  }
  const emailed = result.email !== null;
  if (result.email) noteFeedbackEmail(result.email);
  return { status: 200, body: feedbackOkSchema.parse({ ok: true, emailed, stored: true }) };
}

const captured: OutboundEmail[] = [];
let storedCount = 0;
let failNextSend = false;

export function feedbackCaptureEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.FEEDBACK_CAPTURE === "1" && env.NODE_ENV !== "production";
}

/** Test-only. The next configured send returns send_failed after the row is stored. */
export function armFeedbackSendFailure(env: NodeJS.ProcessEnv = process.env): boolean {
  if (!feedbackCaptureEnabled(env)) return false;
  failNextSend = true;
  return true;
}

export function noteFeedbackEmail(message: OutboundEmail): void {
  if (feedbackCaptureEnabled()) captured.push(message);
}

export function feedbackCaptureSnapshot(): { emails: OutboundEmail[]; stored: number } {
  return { emails: captured.slice(), stored: storedCount };
}

export function clearFeedbackCapture(): void {
  captured.length = 0;
  storedCount = 0;
}

function usernameFrom(handle: string | null, name: string | null): string {
  const fromHandle = (handle ?? "").trim();
  if (fromHandle) return fromHandle.replace(/^@/, "");
  const slug = slugHandle(name ?? "", 24);
  return slug || "user";
}

export async function submitFeedback(
  sql: Sql,
  raw: Parameters<typeof parseFeedback>[0],
  ctx: {
    now: Date;
    ip: string;
    user: FeedbackUser | null;
    limiter: FeedbackLimiter;
    send: (message: OutboundEmail) => Promise<void>;
    version: string;
    commit: string;
    userAgent: string;
    env?: NodeJS.ProcessEnv;
  },
): Promise<FeedbackResult> {
  const parsed = parseFeedback(raw, ctx.now.getTime());
  if (parsed.kind === "ignore") return { status: "ignored" };
  if (parsed.kind === "invalid") return { status: "invalid" };

  const at = ctx.now.getTime();
  const userId = ctx.user?.id ?? null;
  const limit = ctx.limiter.check({ userId, ip: ctx.ip, at });
  if (!limit.ok) return { status: "limited" };

  await sql`delete from feedback where created_at < now() - interval '12 months'`;

  let username: string | null = null;
  let accountEmail: string | null = null;
  if (ctx.user) {
    const rows = await sql<{ handle: string | null; name: string | null; email: string | null }>`
      select p.handle as handle, u."name" as name, u."email" as email
      from "user" u
      left join profiles p on p.user_id = u."id"
      where u."id" = ${ctx.user.id}
      limit 1
    `;
    const row = rows[0];
    username = usernameFrom(row?.handle ?? null, row?.name ?? null);
    accountEmail = row?.email ?? ctx.user.email;
  }

  const replyEmail = ctx.user ? null : parsed.replyEmail;
  const replyTo = ctx.user ? accountEmail : parsed.replyEmail;
  const id = crypto.randomUUID();
  const type: FeedbackType = parsed.type;
  const surface: FeedbackSurface = parsed.surface;
  const text = feedbackBody({
    type,
    message: parsed.message,
    pageUrl: parsed.pageUrl,
    version: ctx.version,
    commit: ctx.commit,
    surface,
    userAgent: ctx.userAgent,
    viewport: parsed.viewport,
    locale: parsed.locale,
    utc: formatUtc(ctx.now),
    berlin: formatBerlin(ctx.now),
    userId,
    username,
    replyEmail,
  });

  await sql`
    insert into feedback (
      id, type, message, page_url, app_version, app_commit, surface, user_agent,
      viewport, locale, user_id, username, reply_email, created_at
    ) values (
      ${id}, ${type}, ${parsed.message}, ${parsed.pageUrl}, ${ctx.version}, ${ctx.commit},
      ${surface}, ${ctx.userAgent}, ${parsed.viewport}, ${parsed.locale},
      ${userId}, ${username}, ${replyEmail}, ${ctx.now.toISOString()}
    )
  `;
  storedCount += 1;
  ctx.limiter.hit({ userId, ip: ctx.ip, at });

  const env = ctx.env ?? process.env;
  if (!feedbackMailEnabled(env)) return { status: "ok", id, email: null };
  if (failNextSend && feedbackCaptureEnabled(env)) {
    failNextSend = false;
    return { status: "send_failed", id };
  }

  const email: OutboundEmail = {
    to: feedbackRecipient(env),
    subject: feedbackSubject(type, parsed.message),
    text,
  };
  if (replyTo) email.replyTo = replyTo;
  try {
    await ctx.send(email);
  } catch {
    return { status: "send_failed", id };
  }
  return { status: "ok", id, email };
}

export async function deliverFeedback(
  sql: Sql,
  raw: Parameters<typeof parseFeedback>[0],
  ctx: {
    now: Date;
    ip: string;
    user: FeedbackUser | null;
    limiter: FeedbackLimiter;
    version: string;
    commit: string;
    userAgent: string;
    env?: NodeJS.ProcessEnv;
  },
): Promise<FeedbackHttpResult> {
  const env = ctx.env ?? process.env;
  const { send } = await import("../../lib/providers/email/index.ts");
  const result = await submitFeedback(sql, raw, {
    ...ctx,
    env,
    send: (message) => send(message, env),
  });
  return presentFeedback(result);
}
