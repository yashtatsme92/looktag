import { isSameSiteAllowed } from "../../lib/auth/same-site.ts";
import { createReportLimiter, type ReportLimiter } from "../../lib/ugc/rate-limit.ts";
import { parseAdminReportStatusFilter } from "../../lib/ugc/validate.ts";
import type { Sql } from "../../lib/providers/db/types.ts";
import type { VerifiedUser } from "../../lib/auth/verify.server.ts";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const reportLimiter = createReportLimiter();

export type UgcHttpDeps = {
  readUser?: (request: Request) => Promise<VerifiedUser | null>;
  isAdmin?: (user: VerifiedUser) => Promise<boolean>;
  sql?: Sql;
  limiter?: ReportLimiter;
};

async function sqlClient(deps: UgcHttpDeps): Promise<Sql> {
  if (deps.sql) return deps.sql;
  const { getSql } = await import("../../lib/db.ts");
  return getSql();
}

async function readUser(request: Request, deps: UgcHttpDeps): Promise<VerifiedUser | null> {
  if (deps.readUser) return deps.readUser(request);
  const { userFromRequest } = await import("../../lib/auth/request-user.server.ts");
  return userFromRequest(request);
}

async function signedIn(request: Request, deps: UgcHttpDeps): Promise<{ user: VerifiedUser } | Response> {
  if (!isSameSiteAllowed(request.headers, request.method)) return json({ error: "Forbidden" }, 403);
  const user = await readUser(request, deps);
  if (!user) return json({ error: "Unauthorized" }, 401);
  return { user };
}

async function adminOnly(request: Request, deps: UgcHttpDeps): Promise<{ user: VerifiedUser } | Response> {
  const gate = await signedIn(request, deps);
  if (gate instanceof Response) return gate;
  const isAdmin =
    deps.isAdmin ??
    (async (user: VerifiedUser) => {
      const { isAdminSessionUser } = await import("../../lib/admin/guard.server.ts");
      return isAdminSessionUser(user);
    });
  if (!(await isAdmin(gate.user))) return json({ error: "Forbidden" }, 403);
  return gate;
}

async function readJson(request: Request): Promise<unknown | Response> {
  try {
    return (await request.json()) as unknown;
  } catch {
    return json({ error: "Invalid" }, 400);
  }
}

export async function handleCreateReport(request: Request, deps: UgcHttpDeps = {}): Promise<Response> {
  const gate = await signedIn(request, deps);
  if (gate instanceof Response) return gate;
  const body = await readJson(request);
  if (body instanceof Response) return body;
  try {
    const { createReport } = await import("../services/ugc.ts");
    const result = await createReport(await sqlClient(deps), gate.user.id, body, deps.limiter ?? reportLimiter);
    if (result.status === "invalid") return json({ error: "Invalid" }, 400);
    if (result.status === "missing") return json({ error: "Not found" }, 404);
    if (result.status === "limited") return json({ error: "rate_limited" }, 429);
    return json({ ok: true, report: result.report }, 200);
  } catch (error) {
    console.error("[api/v1/reports] create failed", error);
    return json({ error: "Internal server error" }, 500);
  }
}

export async function handleListBlocks(request: Request, deps: UgcHttpDeps = {}): Promise<Response> {
  const gate = await signedIn(request, deps);
  if (gate instanceof Response) return gate;
  try {
    const { listBlocks } = await import("../services/ugc.ts");
    const blocks = await listBlocks(await sqlClient(deps), gate.user.id);
    return json({ blocks }, 200);
  } catch (error) {
    console.error("[api/v1/blocks] list failed", error);
    return json({ error: "Internal server error" }, 500);
  }
}

export async function handleCreateBlock(request: Request, deps: UgcHttpDeps = {}): Promise<Response> {
  const gate = await signedIn(request, deps);
  if (gate instanceof Response) return gate;
  const body = await readJson(request);
  if (body instanceof Response) return body;
  try {
    const { addBlock } = await import("../services/ugc.ts");
    const result = await addBlock(await sqlClient(deps), gate.user.id, body);
    if (result.status === "invalid") return json({ error: "Invalid" }, 400);
    if (result.status === "self") return json({ error: "Cannot block yourself" }, 400);
    if (result.status === "missing") return json({ error: "Not found" }, 404);
    return json({ ok: true, userId: result.userId, blocked: true }, 200);
  } catch (error) {
    console.error("[api/v1/blocks] create failed", error);
    return json({ error: "Internal server error" }, 500);
  }
}

export async function handleDeleteBlock(
  request: Request,
  userId: string,
  deps: UgcHttpDeps = {},
): Promise<Response> {
  const gate = await signedIn(request, deps);
  if (gate instanceof Response) return gate;
  try {
    const { removeBlock } = await import("../services/ugc.ts");
    const result = await removeBlock(await sqlClient(deps), gate.user.id, userId);
    if (result.status === "invalid") return json({ error: "Invalid" }, 400);
    return json({ ok: true, userId: result.userId, blocked: false }, 200);
  } catch (error) {
    console.error("[api/v1/blocks] delete failed", error);
    return json({ error: "Internal server error" }, 500);
  }
}

export async function handleListAdminReports(request: Request, deps: UgcHttpDeps = {}): Promise<Response> {
  const gate = await adminOnly(request, deps);
  if (gate instanceof Response) return gate;
  try {
    const { listAdminReports } = await import("../services/ugc.ts");
    const status = parseAdminReportStatusFilter(new URL(request.url).searchParams.get("status"));
    const reports = await listAdminReports(await sqlClient(deps), status);
    return json({ reports }, 200);
  } catch (error) {
    console.error("[api/v1/admin/reports] list failed", error);
    return json({ error: "Internal server error" }, 500);
  }
}

export async function handlePatchAdminReport(
  request: Request,
  reportId: string,
  deps: UgcHttpDeps = {},
): Promise<Response> {
  const gate = await adminOnly(request, deps);
  if (gate instanceof Response) return gate;
  const body = await readJson(request);
  if (body instanceof Response) return body;
  try {
    const { patchAdminReport } = await import("../services/ugc.ts");
    const result = await patchAdminReport(await sqlClient(deps), gate.user.id, reportId, body);
    if (result.status === "invalid") return json({ error: "Invalid" }, 400);
    if (result.status === "missing") return json({ error: "Not found" }, 404);
    return json({ ok: true, report: result.report, hiddenLookId: result.hiddenLookId }, 200);
  } catch (error) {
    console.error("[api/v1/admin/reports] patch failed", error);
    return json({ error: "Internal server error" }, 500);
  }
}
