import type { Sql } from "../../lib/providers/db/types.ts";
import type { ReportLimiter } from "../../lib/ugc/rate-limit.ts";
import {
  isSelfBlock,
  parseAdminReportPatch,
  parseBlockUserId,
  parseReportInput,
  type ReportStatus,
} from "../../lib/ugc/validate.ts";

export type UgcReportRow = {
  id: string;
  reporter_user_id: string;
  target_type: "look" | "user";
  target_id: string;
  reason: string;
  details: string;
  status: ReportStatus;
  created_at: string | Date;
  resolved_at: string | Date | null;
  resolved_by: string | null;
};

export type PublicReport = {
  id: string;
  reporterUserId: string;
  targetType: "look" | "user";
  targetId: string;
  reason: string;
  details: string;
  status: ReportStatus;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
};

function iso(value: string | Date | null | undefined): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export function presentReport(row: UgcReportRow): PublicReport {
  return {
    id: row.id,
    reporterUserId: row.reporter_user_id,
    targetType: row.target_type,
    targetId: row.target_id,
    reason: row.reason,
    details: row.details,
    status: row.status,
    createdAt: iso(row.created_at) ?? "",
    resolvedAt: iso(row.resolved_at),
    resolvedBy: row.resolved_by,
  };
}

async function targetExists(sql: Sql, targetType: "look" | "user", targetId: string): Promise<boolean> {
  if (targetType === "look") {
    const rows = await sql<{ id: string }>`select id from looks where id = ${targetId} limit 1`;
    return Boolean(rows[0]);
  }
  const users = await sql<{ id: string }>`select id from "user" where id = ${targetId} limit 1`;
  if (users[0]) return true;
  const profiles = await sql<{ user_id: string }>`select user_id from profiles where user_id = ${targetId} limit 1`;
  return Boolean(profiles[0]);
}

export async function createReport(
  sql: Sql,
  reporterUserId: string,
  raw: unknown,
  limiter: ReportLimiter,
  now = new Date(),
): Promise<
  | { status: "ok"; report: PublicReport }
  | { status: "invalid" }
  | { status: "missing" }
  | { status: "limited" }
> {
  const parsed = parseReportInput(raw);
  if (!parsed) return { status: "invalid" };
  const at = now.getTime();
  if (!limiter.check({ userId: reporterUserId, at }).ok) return { status: "limited" };
  if (!(await targetExists(sql, parsed.targetType, parsed.targetId))) return { status: "missing" };

  const id = crypto.randomUUID();
  await sql`
    insert into ugc_reports (
      id, reporter_user_id, target_type, target_id, reason, details, status, created_at
    ) values (
      ${id}, ${reporterUserId}, ${parsed.targetType}, ${parsed.targetId}, ${parsed.reason},
      ${parsed.details}, 'open', ${now.toISOString()}
    )
  `;
  limiter.hit({ userId: reporterUserId, at });
  const rows = await sql<UgcReportRow>`
    select id, reporter_user_id, target_type, target_id, reason, details, status, created_at, resolved_at, resolved_by
    from ugc_reports where id = ${id} limit 1
  `;
  return { status: "ok", report: presentReport(rows[0]!) };
}

export async function listBlocks(sql: Sql, blockerUserId: string): Promise<string[]> {
  const rows = await sql<{ blocked_user_id: string }>`
    select blocked_user_id from user_blocks
    where blocker_user_id = ${blockerUserId}
    order by created_at desc, blocked_user_id asc
  `;
  return rows.map((row) => row.blocked_user_id);
}

export async function addBlock(
  sql: Sql,
  blockerUserId: string,
  raw: unknown,
): Promise<{ status: "ok"; userId: string } | { status: "invalid" } | { status: "self" } | { status: "missing" }> {
  const blockedUserId = parseBlockUserId(raw);
  if (!blockedUserId) return { status: "invalid" };
  if (isSelfBlock(blockerUserId, blockedUserId)) return { status: "self" };
  if (!(await targetExists(sql, "user", blockedUserId))) return { status: "missing" };
  await sql`
    insert into user_blocks (blocker_user_id, blocked_user_id, created_at)
    values (${blockerUserId}, ${blockedUserId}, now())
    on conflict (blocker_user_id, blocked_user_id) do nothing
  `;
  return { status: "ok", userId: blockedUserId };
}

export async function removeBlock(
  sql: Sql,
  blockerUserId: string,
  rawUserId: unknown,
): Promise<{ status: "ok"; userId: string } | { status: "invalid" }> {
  const blockedUserId = parseBlockUserId(rawUserId);
  if (!blockedUserId) return { status: "invalid" };
  await sql`
    delete from user_blocks
    where blocker_user_id = ${blockerUserId} and blocked_user_id = ${blockedUserId}
  `;
  return { status: "ok", userId: blockedUserId };
}

export async function listAdminReports(
  sql: Sql,
  status: ReportStatus | "all",
): Promise<PublicReport[]> {
  const rows =
    status === "all"
      ? await sql<UgcReportRow>`
          select id, reporter_user_id, target_type, target_id, reason, details, status, created_at, resolved_at, resolved_by
          from ugc_reports
          order by created_at desc, id desc
          limit 200
        `
      : await sql<UgcReportRow>`
          select id, reporter_user_id, target_type, target_id, reason, details, status, created_at, resolved_at, resolved_by
          from ugc_reports
          where status = ${status}
          order by created_at desc, id desc
          limit 200
        `;
  return rows.map(presentReport);
}

export async function patchAdminReport(
  sql: Sql,
  adminUserId: string,
  reportId: string,
  raw: unknown,
  now = new Date(),
): Promise<
  | { status: "ok"; report: PublicReport; hiddenLookId: string | null }
  | { status: "invalid" }
  | { status: "missing" }
> {
  const parsed = parseAdminReportPatch(raw);
  if (!parsed) return { status: "invalid" };
  const existing = await sql<UgcReportRow>`
    select id, reporter_user_id, target_type, target_id, reason, details, status, created_at, resolved_at, resolved_by
    from ugc_reports where id = ${reportId} limit 1
  `;
  const row = existing[0];
  if (!row) return { status: "missing" };

  await sql`
    update ugc_reports
    set status = ${parsed.status}, resolved_at = ${now.toISOString()}, resolved_by = ${adminUserId}
    where id = ${reportId}
  `;

  let hiddenLookId: string | null = null;
  if (parsed.hideLook && row.target_type === "look") {
    await sql`
      update looks set published = false, updated_at = ${now.getTime()}
      where id = ${row.target_id}
    `;
    hiddenLookId = row.target_id;
  }

  const updated = await sql<UgcReportRow>`
    select id, reporter_user_id, target_type, target_id, reason, details, status, created_at, resolved_at, resolved_by
    from ugc_reports where id = ${reportId} limit 1
  `;
  return { status: "ok", report: presentReport(updated[0]!), hiddenLookId };
}

export async function blockedAuthorIds(sql: Sql, viewerUserId: string | null | undefined): Promise<string[]> {
  if (!viewerUserId) return [];
  return listBlocks(sql, viewerUserId);
}
