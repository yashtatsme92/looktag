export type EmailProviderName = "console" | "resend";

export type OutboundEmail = {
  to: string;
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string;
};

export interface EmailSender {
  send(message: OutboundEmail): Promise<void>;
}
