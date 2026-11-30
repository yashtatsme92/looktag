import type { OutboundEmail } from "./types.ts";

export const RESEND_EMAILS_URL = "https://api.resend.com/emails";
export const EMAIL_FROM_DEFAULT = "Looktag <feedback@thelooktag.com>";

type Env = { RESEND_API_KEY?: string; EMAIL_FROM?: string };

/** The only place that reads RESEND_API_KEY. */
export function readResendApiKey(env: Env = process.env): string {
  return env.RESEND_API_KEY?.trim() ?? "";
}

export function readEmailFrom(env: Env = process.env): string {
  const value = env.EMAIL_FROM?.trim() ?? "";
  return value || EMAIL_FROM_DEFAULT;
}

/** Posts one message. Throws on a missing key or a non-2xx response. Never logs the key. */
export async function send(message: OutboundEmail, env: Env = process.env): Promise<void> {
  const apiKey = readResendApiKey(env);
  if (!apiKey) throw new Error("EMAIL_PROVIDER=resend requires RESEND_API_KEY.");
  const body: Record<string, unknown> = {
    from: readEmailFrom(env),
    to: [message.to],
    subject: message.subject,
  };
  if (message.text) body.text = message.text;
  if (message.html) body.html = message.html;
  if (message.replyTo) body.reply_to = message.replyTo;
  const response = await fetch(RESEND_EMAILS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Resend send failed (${response.status}).`);
}
