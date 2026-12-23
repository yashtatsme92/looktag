export const REPORT_TARGET_TYPES = ["look", "user"] as const;
export const REPORT_REASONS = [
  "spam",
  "harassment",
  "hate",
  "sexual",
  "violence",
  "impersonation",
  "other",
] as const;
export const REPORT_STATUSES = ["open", "resolved", "dismissed"] as const;
export const REPORT_DETAILS_MAX = 1000;
export const REPORT_ID_MAX = 128;

export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export type ReportInput = {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details: string;
};

export type BlockInput = { userId: string };

export type AdminReportPatch = {
  status: "resolved" | "dismissed";
  hideLook: boolean;
};

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/;

function asRecord(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return raw as Record<string, unknown>;
}

function cleanId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  if (!id || id.length > REPORT_ID_MAX || !ID_PATTERN.test(id)) return null;
  return id;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  if (typeof value !== "string") return null;
  return (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

export function parseReportInput(raw: unknown): ReportInput | null {
  const body = asRecord(raw);
  if (!body) return null;
  const targetType = oneOf(body.target_type ?? body.targetType, REPORT_TARGET_TYPES);
  const targetId = cleanId(body.target_id ?? body.targetId);
  const reason = oneOf(body.reason, REPORT_REASONS);
  if (!targetType || !targetId || !reason) return null;
  const detailsRaw = body.details;
  if (detailsRaw != null && typeof detailsRaw !== "string") return null;
  const details = (detailsRaw ?? "").trim();
  if (details.length > REPORT_DETAILS_MAX) return null;
  return { targetType, targetId, reason, details };
}

export function parseBlockUserId(raw: unknown): string | null {
  if (typeof raw === "string") return cleanId(raw);
  const body = asRecord(raw);
  if (!body) return null;
  return cleanId(body.user_id ?? body.userId ?? body.blocked_user_id ?? body.blockedUserId);
}

export function isSelfBlock(blockerUserId: string, blockedUserId: string): boolean {
  return blockerUserId === blockedUserId;
}

export function parseAdminReportPatch(raw: unknown): AdminReportPatch | null {
  const body = asRecord(raw);
  if (!body) return null;
  const status = oneOf(body.status, ["resolved", "dismissed"] as const);
  if (!status) return null;
  const hideLook = body.hide_look === true || body.hideLook === true;
  return { status, hideLook };
}

export function parseAdminReportStatusFilter(raw: unknown): ReportStatus | "all" {
  if (raw == null || raw === "") return "open";
  if (raw === "all") return "all";
  return oneOf(raw, REPORT_STATUSES) ?? "open";
}
