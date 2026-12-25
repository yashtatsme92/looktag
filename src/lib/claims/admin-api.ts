import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { notFound } from "@tanstack/react-router";
import { PublicError } from "@/lib/errors/public-error";
import { parseAdminClaimId, parseCleanupInput, parseProfileLinkInput, adminClaimUrl, adminProfileUrl } from "./admin-input";

export type { AdminClaimInput } from "./admin-input";

const claimsAdminMiddleware = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    const { getBearerToken } = await import("@/lib/auth/client");
    return next({ sendContext: { bearerToken: getBearerToken() ?? undefined } });
  })
  .server(async ({ next, context }) => {
    const { requireAdminSameSite } = await import("@/lib/admin/guard.server");
    const { setResponseHeader, setResponseStatus } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    let user;
    try {
      user = await requireAdminSameSite(context.bearerToken);
    } catch (error) {
      if (error instanceof Error && (error.name === "UnauthorizedError" || error.name === "ForbiddenError")) {
        setResponseStatus(404);
        throw notFound();
      }
      throw error;
    }
    // This feature excludes password accounts, including the bootstrap exception.
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    const password = await sql<{ id: string }>`
      select id from "account" where "userId" = ${user.id} and "providerId" = 'credential' limit 1
    `;
    if (password[0]) {
      setResponseStatus(404);
      throw notFound();
    }
    return next({ context: { userId: user.id } });
  });

async function limitWrite(userId: string) {
  const { allowNativeNonceIssue } = await import("@/lib/auth/native-nonce");
  if (!allowNativeNonceIssue(`admin-claims:${userId}`, Date.now(), 30, 60_000)) {
    const { setResponseStatus } = await import("@tanstack/react-start/server");
    setResponseStatus(429);
    throw new PublicError("Too many requests. Try again shortly.", { status: 429 });
  }
}

export const checkAdminClaims = createServerFn({ method: "GET" })
  .middleware([claimsAdminMiddleware])
  .handler(async () => ({ ok: true as const }));

export const listAdminClaims = createServerFn({ method: "GET" })
  .middleware([claimsAdminMiddleware])
  .handler(async () => {
    const [{ getSql }, { listClaims }] = await Promise.all([
      import("@/lib/db"), import("@/server/services/claims-admin"),
    ]);
    return listClaims(await getSql());
  });

export const createAdminClaim = createServerFn({ method: "POST" })
  .middleware([claimsAdminMiddleware])
  .validator((data: FormData) => data)
  .handler(async ({ data, context }) => {
    await limitWrite(context.userId);
    const { createAdminClaimFromForm } = await import("./admin-create.server");
    return createAdminClaimFromForm(data);
  });

export const revokeAdminClaim = createServerFn({ method: "POST" })
  .middleware([claimsAdminMiddleware])
  .validator((data: { claimId: string }) => data)
  .handler(async ({ data, context }) => {
    await limitWrite(context.userId);
    const claimId = parseAdminClaimId(data);
    const [{ getSql }, { revokeClaim }] = await Promise.all([
      import("@/lib/db"), import("@/server/services/claims-admin"),
    ]);
    await revokeClaim(await getSql(), claimId);
    return { ok: true as const };
  });

export const reissueAdminClaim = createServerFn({ method: "POST" })
  .middleware([claimsAdminMiddleware])
  .validator((data: { claimId: string }) => data)
  .handler(async ({ data, context }) => {
    await limitWrite(context.userId);
    const claimId = parseAdminClaimId(data);
    // Validate configuration before changing the token.
    adminClaimUrl("", process.env.APP_URL);
    const [{ getSql }, { reissueClaim }] = await Promise.all([
      import("@/lib/db"), import("@/server/services/claims-admin"),
    ]);
    let token: string;
    try {
      ({ token } = await reissueClaim(await getSql(), claimId));
    } catch {
      throw new PublicError("Unable to reissue this claim.");
    }
    return { claimUrl: adminClaimUrl(token, process.env.APP_URL) };
  });

export const createAdminProfileLink = createServerFn({ method: "POST" })
  .middleware([claimsAdminMiddleware])
  .validator((data: { claimIds: string[] }) => parseProfileLinkInput(data))
  .handler(async ({ data, context }) => {
    await limitWrite(context.userId);
    adminProfileUrl("placeholder", process.env.APP_URL);
    const [{ getSql }, { createProfileBatch }] = await Promise.all([
      import("@/lib/db"), import("@/server/services/claims-admin"),
    ]);
    try {
      const result = await createProfileBatch(await getSql(), data.claimIds);
      return { profileUrl: adminProfileUrl(result.token, process.env.APP_URL), count: result.count };
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (/^Need |^A profile |^Looks must |^These looks |^That handle|^A profile link needs/.test(message)) {
        throw new PublicError(message);
      }
      throw new PublicError("Could not create a profile link.");
    }
  });

export const cleanupAdminClaims = createServerFn({ method: "POST" })
  .middleware([claimsAdminMiddleware])
  .validator((data: { apply?: boolean }) => data)
  .handler(async ({ data, context }) => {
    await limitWrite(context.userId);
    const { apply } = parseCleanupInput(data);
    const [{ getSql }, { cleanupClaims }, { deleteLookPhotoSet }] =
      await Promise.all([
        import("@/lib/db"), import("@/server/services/claims-admin"),
        import("@/lib/looks/photo-store.server"),
      ]);
    return cleanupClaims(await getSql(), {
      apply,
      deletePhotos: (raw, gallery) => deleteLookPhotoSet(raw, gallery ?? null),
    });
  });
