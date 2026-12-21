import { COPY } from "../../errors/copy.ts";
import type { ProductSearchOutcome, ProductSearchRequest, VisionResult } from "./types.ts";

/** Deterministic stand-in. No network. */
export async function describeImage(
  _apiKey?: string,
  _body?: Record<string, unknown>,
): Promise<VisionResult> {
  return { ok: false, error: COPY.findUnavailable };
}

export async function searchProducts(_input?: ProductSearchRequest): Promise<null> {
  return null;
}

export async function searchProductsWithMeta(_input?: ProductSearchRequest): Promise<ProductSearchOutcome> {
  return { response: null };
}
