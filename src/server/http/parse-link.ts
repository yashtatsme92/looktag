import { isSameSiteAllowed } from "../../lib/auth/same-site.ts";
import type { VerifiedUser } from "../../lib/auth/verify.server.ts";
import { fetchProductMeta, metaHasPriceLeak, type ProductMeta } from "../../lib/ai/product-meta.ts";
import { parseLinkLimiter } from "../../lib/ai/parse-link-limit.ts";
import { SafeFetchError } from "../../lib/net/safe-fetch.ts";
import { settleRequestError } from "../../lib/http/client-abort.ts";
import { USERNAME_FIRST } from "../services/username-gate.ts";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export type ParseLinkDeps = {
  readUser?: (request: Request) => Promise<VerifiedUser | null>;
  isAdmin?: (user: VerifiedUser) => Promise<boolean>;
  assertCreator?: (userId: string) => Promise<void>;
  allow?: (userId: string) => boolean;
  fetchMeta?: (url: string) => Promise<ProductMeta>;
};

function publicMeta(meta: ProductMeta): ProductMeta {
  return {
    title: meta.title,
    brand: meta.brand,
    canonicalUrl: meta.canonicalUrl,
    retailerDomain: meta.retailerDomain,
  };
}

/** POST /api/v1/looks/parse-link — signed-in creators and admins only. */
export async function handleParseLink(request: Request, deps: ParseLinkDeps = {}): Promise<Response> {
  if (!isSameSiteAllowed(request.headers, request.method)) {
    return json({ error: "Forbidden" }, 403);
  }
  try {
    const readUser =
      deps.readUser ??
      (async (req: Request) => {
        const { userFromRequest } = await import("../../lib/auth/request-user.server.ts");
        return userFromRequest(req);
      });
    const user = await readUser(request);
    if (!user) return json({ error: "Unauthorized" }, 401);

    const isAdmin =
      deps.isAdmin ??
      (async (signedIn: VerifiedUser) => {
        const { isAdminSessionUser } = await import("../../lib/admin/guard.server.ts");
        return isAdminSessionUser(signedIn);
      });
    const admin = await isAdmin(user);
    if (!admin) {
      const assertCreator =
        deps.assertCreator ??
        (async (userId: string) => {
          const { getSql } = await import("../../lib/db.ts");
          const { assertUsernameReady } = await import("../services/username-gate.ts");
          await assertUsernameReady(await getSql(), userId);
        });
      try {
        await assertCreator(user.id);
      } catch (error) {
        const message = error instanceof Error ? error.message : USERNAME_FIRST;
        return json({ error: message }, 403);
      }
    }

    const allow = deps.allow ?? ((userId: string) => parseLinkLimiter.allow(userId));
    if (!allow(user.id)) return json({ error: "Too many requests" }, 429);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Bad request" }, 400);
    }
    const url = body && typeof body === "object" ? (body as { url?: unknown }).url : undefined;
    if (typeof url !== "string" || !url.trim()) return json({ error: "Bad request" }, 400);

    const fetchMeta = deps.fetchMeta ?? ((pageUrl: string) => fetchProductMeta(pageUrl));
    const meta = publicMeta(await fetchMeta(url.trim()));
    if (metaHasPriceLeak(meta)) return json({ error: "Internal server error" }, 500);
    return json(meta, 200);
  } catch (error) {
    if (settleRequestError(error).handled) return json({ error: "Client closed request" }, 499);
    if (error instanceof SafeFetchError) {
      if (error.code === "timeout") return json({ error: "Timed out" }, 504);
      if (error.code === "http_error" || error.code === "network_error" || error.code === "not_html") {
        return json({ error: "Unable to read link" }, 422);
      }
      return json({ error: "Bad request" }, 400);
    }
    console.error("[api/v1/looks/parse-link] request failed", error);
    return json({ error: "Internal server error" }, 500);
  }
}
