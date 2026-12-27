import { tagOffers, visualShopTarget } from "./offers.ts";
import { retailerLabel } from "./retailers.ts";
import type { ProductOffer, ProductTag } from "./types.ts";

export type PieceOfferPill = {
  id: string;
  url: string;
  retailerId: string;
  /** Piece label + retailer. Never a price. */
  label: string;
  retailer: string;
  selected: boolean;
};

/** The shop link shoppers open for this piece: as worn, else the first live page, else the pasted link. */
export function pieceShopLink(tag: ProductTag): string {
  return visualShopTarget(tag)?.url?.trim() || (tag.url || "").trim();
}

function sameUrl(a: string, b: string): boolean {
  return a.trim().replace(/\/$/, "") === b.trim().replace(/\/$/, "");
}

/** Recommended shop links for the piece card, in the order they were found. Labels carry no price. */
export function pieceOfferPills(tag: Pick<ProductTag, "name"> & ProductTag): PieceOfferPill[] {
  const current = pieceShopLink(tag);
  const seen = new Set<string>();
  const pills: PieceOfferPill[] = [];
  for (const offer of tagOffers(tag)) {
    const url = (offer.url || "").trim();
    if (!url) continue;
    const key = url.replace(/\/$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    const retailer = retailerLabel({ retailerId: offer.retailerId, url });
    const piece = (tag.name || "").trim();
    pills.push({
      id: offer.id || url,
      url,
      retailerId: offer.retailerId || "",
      retailer,
      label: piece ? `${piece} · ${retailer}` : retailer,
      selected: Boolean(current) && sameUrl(current, url),
    });
  }
  return pills;
}

/** Pick a recommended shop link. Stored as the "as worn" page so it stays the shop link after save. */
export function selectPieceOffer(
  tag: ProductTag,
  offer: Pick<ProductOffer, "url" | "retailerId">,
): ProductTag {
  const url = (offer.url || "").trim();
  if (!url) return tag;
  return {
    ...tag,
    url,
    retailerId: offer.retailerId || tag.retailerId,
    wornUrl: url,
    wornRetailerId: offer.retailerId || "",
  };
}

/** Manual edit of the Shop link field. Keeps the typed page as the shop link when offers exist. */
export function editPieceShopLink(tag: ProductTag, url: string, detectedRetailerId?: string): ProductTag {
  const next: ProductTag = {
    ...tag,
    url,
    retailerId: detectedRetailerId || tag.retailerId,
  };
  if (tagOffers(tag).length > 0 || (tag.wornUrl || "").trim()) {
    next.wornUrl = url;
    next.wornRetailerId = detectedRetailerId || (url.trim() ? tag.wornRetailerId || "" : "");
  }
  return next;
}
