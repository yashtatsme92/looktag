import { send as consoleSend } from "./console.ts";
import { readResendApiKey, send as resendSend } from "./resend.ts";
import type { EmailProviderName, EmailSender, OutboundEmail } from "./types.ts";
import { unknownProvider } from "../unknown.ts";

export type { EmailProviderName, EmailSender, OutboundEmail };

type Env = {
  EMAIL_PROVIDER?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  NODE_ENV?: string;
};

const EMAIL_PROVIDERS = ["console", "resend"] as const;

/** `EMAIL_PROVIDER=console|resend`. Unset stays `console` for local and tests. */
export function resolveEmailProvider(env: Env = process.env): EmailProviderName {
  const named = env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (named && named !== "console" && named !== "resend") unknownProvider("EMAIL_PROVIDER", named, EMAIL_PROVIDERS);
  if (named === "resend") {
    if ((env.NODE_ENV ?? "").trim() === "production" && !readResendApiKey(env)) {
      throw new Error("EMAIL_PROVIDER=resend requires RESEND_API_KEY.");
    }
    return "resend";
  }
  return "console";
}

export function emailSender(env: Env = process.env): EmailSender {
  if (resolveEmailProvider(env) === "resend") return { send: (message) => resendSend(message, env) };
  return { send: consoleSend };
}

export async function send(message: OutboundEmail): Promise<void> {
  await emailSender().send(message);
}
