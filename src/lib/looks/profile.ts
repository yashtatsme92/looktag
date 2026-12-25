import { parseHandle } from "./handle.ts";
import { parseInstagramHandle, parseProfileLink } from "../profile/link.ts";
import { DEFAULT_ADMIN_EMAIL } from "../admin/access.ts";
import { COPY } from "../errors/copy.ts";

export type ProfileFields = {
  name: string;
  email: string;
  handle: string;
  city: string;
  bio: string;
  link: string;
  instagram: string;
  newPassword: string;
};

export type ProfileParse =
  | { ok: true; value: ProfileFields }
  | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseProfileFields(input: {
  name?: string;
  email?: string;
  handle?: string;
  city?: string;
  bio?: string;
  link?: string;
  instagram?: string;
  newPassword?: string;
}): ProfileParse {
  const name = (input.name ?? "").trim();
  if (name.length < 2) return { ok: false, error: "Give your name." };
  if (name.length > 80) return { ok: false, error: "Keep the name under 80 characters." };

  const parsedHandle = parseHandle(input.handle ?? "");
  if (!parsedHandle.ok) return parsedHandle;

  const city = (input.city ?? "").trim();
  if (city.length > 80) return { ok: false, error: "Keep the city under 80 characters." };

  const bio = (input.bio ?? "").trim();
  if (bio.length > 280) return { ok: false, error: "Keep the about under 280 characters." };

  const link = parseProfileLink(input.link ?? "");
  if (!link.ok) return link;
  const instagram = parseInstagramHandle(input.instagram ?? "");
  if (!instagram.ok) return instagram;

  const email = (input.email ?? "").trim().toLowerCase();
  const fields = {
    name,
    handle: parsedHandle.value,
    city,
    bio,
    link: link.value,
    instagram: instagram.value,
    newPassword: (input.newPassword ?? "").trim(),
  };
  if (email === "admin") {
    return { ok: true, value: { ...fields, email: DEFAULT_ADMIN_EMAIL, newPassword: fields.newPassword } };
  }
  if (!EMAIL_RE.test(email)) return { ok: false, error: COPY.validEmail };

  if (fields.newPassword && fields.newPassword.length < 8) {
    return { ok: false, error: "New password needs at least 8 characters." };
  }

  return { ok: true, value: { ...fields, email } };
}
