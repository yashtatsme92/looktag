import { Buffer } from "node:buffer";
import { lookIdSchema } from "./api-contract.ts";

/** Keyset position: feed order is created_at desc, then id desc. */
export type LookCursor = {
  createdAt: number;
  id: string;
};

export class InvalidLookCursorError extends Error {
  constructor() {
    super("Bad request");
    this.name = "InvalidLookCursorError";
  }
}

export function encodeLookCursor(cursor: LookCursor): string {
  return Buffer.from(JSON.stringify({ createdAt: cursor.createdAt, id: cursor.id }), "utf8").toString("base64url");
}

export function decodeLookCursor(value: string): LookCursor {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new InvalidLookCursorError();
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  } catch {
    throw new InvalidLookCursorError();
  }
  if (!parsed || typeof parsed !== "object") throw new InvalidLookCursorError();
  const createdAt = (parsed as { createdAt?: unknown }).createdAt;
  const id = (parsed as { id?: unknown }).id;
  if (typeof createdAt !== "number" || !Number.isSafeInteger(createdAt)) throw new InvalidLookCursorError();
  if (typeof id !== "string" || !lookIdSchema.safeParse(id).success) throw new InvalidLookCursorError();
  const cursor = { createdAt, id };
  if (encodeLookCursor(cursor) !== value) throw new InvalidLookCursorError();
  return cursor;
}
