import { isSameSiteAllowed } from "@/lib/auth/same-site";
import { PublicError, isPublicError } from "@/lib/errors/public-error";
import { settleRequestError } from "@/lib/http/client-abort";
import {
  createLookRequestSchema,
  deleteLookResponseSchema,
  lookIdSchema,
  lookResponseSchema,
  looksApiErrorSchema,
  uploadLookImageRequestSchema,
  putLookGalleryRequestSchema,
} from "@/lib/looks/api-contract";
import type { Look } from "@/lib/looks/types";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const errorBody = (error: string) => looksApiErrorSchema.parse({ error });

async function authedUser(request: Request): Promise<{ userId: string } | Response> {
  if (!isSameSiteAllowed(request.headers, request.method)) {
    return json(errorBody("Forbidden"), 403);
  }
  const { userFromRequest } = await import("@/lib/auth/request-user.server");
  const user = await userFromRequest(request);
  if (!user) return json(errorBody("Unauthorized"), 401);
  return { userId: user.id };
}

function isUser(value: { userId: string } | Response): value is { userId: string } {
  return !(value instanceof Response);
}

function publicErrorResponse(error: unknown): Response | null {
  if (!isPublicError(error) || !(error instanceof Error)) return null;
  const status = error instanceof PublicError ? error.status : 400;
  const http = status === 401 || status === 403 || status === 404 || status === 503 ? status : 400;
  return json(errorBody(error.message), http);
}

function failed(error: unknown, label: string): Response {
  if (settleRequestError(error).handled) return json(errorBody("Client closed request"), 499);
  const pub = publicErrorResponse(error);
  if (pub) return pub;
  console.error(label, error);
  return json(errorBody("Internal server error"), 500);
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function lookJson(look: Look) {
  const parsed = lookResponseSchema.safeParse(look);
  if (!parsed.success) {
    console.warn(
      "[api/v1/looks] look does not match response contract",
      parsed.error.issues.map(({ path, code }) => ({ path, code })),
    );
    return json(errorBody("Unable to serialize look"), 500);
  }
  return json(parsed.data, 200);
}

export async function handleCreateLook(request: Request) {
  const user = await authedUser(request);
  if (!isUser(user)) return user;
  const parsed = createLookRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return json(errorBody("Bad request"), 400);
  const now = Date.now();
  const id = parsed.data.id ?? `look-${crypto.randomUUID().replace(/-/g, "")}`;
  const incoming: Look = {
    id,
    userId: user.userId,
    title: parsed.data.title,
    caption: parsed.data.caption ?? "",
    creator: parsed.data.creator?.trim() || "Creator",
    imageSrc: parsed.data.imageSrc,
    createdAt: now,
    updatedAt: now,
    tags: parsed.data.tags ?? [],
    moods: parsed.data.moods,
    collectionId: parsed.data.collectionId,
    crop: parsed.data.crop,
  };
  try {
    const { getSql } = await import("@/lib/db");
    const { persistLook } = await import("@/server/services/look-writes");
    return lookJson(await persistLook(await getSql(), user.userId, incoming));
  } catch (error) {
    return failed(error, "[api/v1/looks] create failed");
  }
}

export async function handleUploadLookImage(request: Request, id: string) {
  const user = await authedUser(request);
  if (!isUser(user)) return user;
  const idParsed = lookIdSchema.safeParse(id);
  if (!idParsed.success) return json(errorBody("Bad request"), 400);
  const parsed = uploadLookImageRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return json(errorBody("Bad request"), 400);
  try {
    const { getSql } = await import("@/lib/db");
    const { replaceLookImage } = await import("@/server/services/look-writes");
    const look = await replaceLookImage(
      await getSql(),
      user.userId,
      idParsed.data,
      parsed.data.imageSrc,
      parsed.data.crop,
    );
    return lookJson(look);
  } catch (error) {
    return failed(error, "[api/v1/looks] upload failed");
  }
}

export async function handlePutLookGallery(request: Request, id: string) {
  const user = await authedUser(request);
  if (!isUser(user)) return user;
  const idParsed = lookIdSchema.safeParse(id);
  if (!idParsed.success) return json(errorBody("Bad request"), 400);
  const parsed = putLookGalleryRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return json(errorBody("Bad request"), 400);
  try {
    const [{ getSql }, { replaceLookGallery }, { userFromRequest }, { isAdminSessionUser }] = await Promise.all([
      import("@/lib/db"),
      import("@/server/services/look-gallery"),
      import("@/lib/auth/request-user.server"),
      import("@/lib/admin/guard.server"),
    ]);
    const session = await userFromRequest(request);
    const look = await replaceLookGallery(await getSql(), user.userId, idParsed.data, parsed.data, {
      isAdmin: await isAdminSessionUser(session),
    });
    return lookJson(look);
  } catch (error) {
    return failed(error, "[api/v1/looks] gallery failed");
  }
}

export async function handleDeleteLook(request: Request, id: string) {
  const user = await authedUser(request);
  if (!isUser(user)) return user;
  const idParsed = lookIdSchema.safeParse(id);
  if (!idParsed.success) return json(errorBody("Bad request"), 400);
  try {
    const { getSql } = await import("@/lib/db");
    const { deleteOwnedLook } = await import("@/server/services/look-writes");
    const deleted = await deleteOwnedLook(await getSql(), user.userId, idParsed.data);
    return json(deleteLookResponseSchema.parse(deleted), 200);
  } catch (error) {
    return failed(error, "[api/v1/looks] delete failed");
  }
}
