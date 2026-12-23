import { REPORT_REASONS, type ReportReason, type ReportTargetType } from "./validate";

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    if (body.error === "rate_limited") return "Please wait a moment and try again.";
    if (body.error === "Unauthorized") return "Sign in to continue.";
    if (body.error) return body.error;
  } catch {
    /* ignore */
  }
  return "Could not send that. Try again.";
}

export async function submitReport(input: {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details?: string;
}): Promise<void> {
  const response = await fetch("/api/v1/reports", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      target_type: input.targetType,
      target_id: input.targetId,
      reason: input.reason,
      details: input.details ?? "",
    }),
  });
  if (!response.ok) throw new Error(await readError(response));
}

export async function blockUser(userId: string): Promise<void> {
  const response = await fetch("/api/v1/blocks", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ user_id: userId }),
  });
  if (!response.ok) throw new Error(await readError(response));
}

export async function unblockUser(userId: string): Promise<void> {
  const response = await fetch(`/api/v1/blocks/${encodeURIComponent(userId)}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error(await readError(response));
}

export async function listBlockedUsers(): Promise<string[]> {
  const response = await fetch("/api/v1/blocks", { credentials: "same-origin" });
  if (!response.ok) throw new Error(await readError(response));
  const body = (await response.json()) as { blocks?: string[] };
  return Array.isArray(body.blocks) ? body.blocks : [];
}

export const REPORT_REASON_LABELS: Record<(typeof REPORT_REASONS)[number], string> = {
  spam: "Spam",
  harassment: "Harassment",
  hate: "Hate",
  sexual: "Sexual content",
  violence: "Violence",
  impersonation: "Impersonation",
  other: "Something else",
};
