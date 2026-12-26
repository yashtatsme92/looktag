import { lookResponseSchema } from "@looktag/shared/looks-api";
import { getBearerToken } from "@/lib/auth/client";
import type { CropRect } from "./crop";
import type { LookImages } from "./image-variants";
import type { Look } from "./types";

export type DraftPhoto = {
  key: string;
  id?: string;
  imageSrc: string;
  crop?: CropRect;
  images?: LookImages;
};

export type GalleryDraft = { slides: DraftPhoto[]; dirty: boolean };

/**
 * Email sign-in keeps the session token in sessionStorage (`captureSessionToken`),
 * and server functions forward it as a bearer. Playwright WebKit on http://127.0.0.1
 * drops the Secure `__Host-` session cookie, so a cookie-only gallery PUT came back
 * 401 and publish bounced to /login. Send the same bearer the server functions use.
 */
function galleryHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  const bearer = getBearerToken();
  if (bearer) headers.authorization = `Bearer ${bearer}`;
  return headers;
}

type PutSlide = { id?: string; imageSrc?: string; crop?: CropRect };

async function putGallery(
  lookId: string,
  body: { slides: PutSlide[]; heroSlideId?: string; pins?: "move" | "clear" },
): Promise<Look> {
  const response = await fetch(`/api/v1/looks/${encodeURIComponent(lookId)}/gallery`, {
    method: "PUT",
    credentials: "same-origin",
    headers: galleryHeaders(),
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(payload.error || "Could not save photos.");
  return lookResponseSchema.parse(payload) as Look;
}

/**
 * Save extra slides in order. New data URLs go up one request at a time so
 * each body stays under the 4MB photo limit. Existing slides are sent by id.
 */
export async function syncLookGallery(
  lookId: string,
  slides: DraftPhoto[],
  opts?: { heroSlideId?: string; pins?: "move" | "clear" },
): Promise<Look> {
  const pending = slides.filter((slide) => slide.imageSrc.startsWith("data:"));
  if (!pending.length) {
    return putGallery(lookId, {
      slides: slides.filter((slide) => slide.id).map((slide) => ({ id: slide.id })),
      heroSlideId: opts?.heroSlideId,
      pins: opts?.pins,
    });
  }
  let result: Look | null = null;
  const known = new Set(slides.filter((slide) => slide.id && !slide.imageSrc.startsWith("data:")).map((slide) => slide.id!));
  for (let index = 0; index < pending.length; index += 1) {
    const body: PutSlide[] = [];
    for (const slide of slides) {
      if (slide.imageSrc.startsWith("data:")) {
        const at = pending.indexOf(slide);
        if (at < index && slide.id) body.push({ id: slide.id });
        else if (at === index) body.push({ id: slide.id, imageSrc: slide.imageSrc, crop: slide.crop });
        continue;
      }
      if (slide.id) body.push({ id: slide.id });
    }
    const last = index === pending.length - 1;
    result = await putGallery(lookId, {
      slides: body,
      heroSlideId: last ? opts?.heroSlideId : undefined,
      pins: last ? opts?.pins : undefined,
    });
    const created = result.gallery?.find((slide) => !known.has(slide.id));
    if (created) {
      pending[index]!.id = created.id;
      pending[index]!.imageSrc = created.imageSrc;
      known.add(created.id);
    }
  }
  if (!result) throw new Error("Could not save photos.");
  return result;
}
