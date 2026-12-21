import { isSameSiteAllowed } from "../../lib/auth/same-site.ts";
import { appendClearedAuthCookies } from "../../lib/auth/clear-auth-cookies.ts";
import { settleRequestError } from "../../lib/http/client-abort.ts";
import type { VerifiedUser } from "../../lib/auth/verify.server.ts";

const json = (body: unknown, status: number, clearAuth = false) => {
  const headers = new Headers({
    "content-type": "application/json",
    "cache-control": "no-store",
  });
  if (clearAuth) appendClearedAuthCookies(headers);
  return new Response(JSON.stringify(body), { status, headers });
};

export type DeleteMeDeps = {
  readUser?: (request: Request) => Promise<VerifiedUser | null>;
  deleteAccount?: (user: VerifiedUser) => Promise<void>;
};

/** DELETE /api/v1/me — cookie session or native Bearer token. */
export async function handleDeleteMe(request: Request, deps: DeleteMeDeps = {}): Promise<Response> {
  if (!isSameSiteAllowed(request.headers, request.method)) {
    return json({ error: "Forbidden" }, 403);
  }
  try {
    const readUser =
      deps.readUser ??
      (async (req: Request) => {
        const { readRequestUser } = await import("@/server/services/profiles");
        return readRequestUser(req);
      });
    const user = await readUser(request);
    if (!user) return json({ error: "Unauthorized" }, 401);
    const deleteAccount =
      deps.deleteAccount ??
      (async (signedIn: VerifiedUser) => {
        const { deleteSignedInAccount } = await import("@/lib/account/delete-account.server");
        await deleteSignedInAccount(signedIn);
      });
    await deleteAccount(user);
    return json({ deleted: true }, 200, true);
  } catch (error) {
    if (settleRequestError(error).handled) {
      return json({ error: "Client closed request" }, 499);
    }
    console.error("[api/v1/me] delete failed", error);
    return json({ error: "Internal server error" }, 500);
  }
}
