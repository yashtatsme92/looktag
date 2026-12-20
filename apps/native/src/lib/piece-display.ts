import { detectRetailer, getRetailer, retailerLabel, visualShopTarget } from "@looktag/shared";
import type { ProductTag } from "@looktag/shared";

export type PieceDisplay = {
  id: string;
  name: string;
  retailer: string;
  shopLabel: string | null;
  url: string | null;
};

/**
 * Piece row for look detail. Name and retailer only. Never a price.
 * A known shop wins. Otherwise the retailer the creator typed is shown.
 * The shop URL is the worn page, else the first live offer (visualShopTarget).
 * The link text is "Shop {retailer}", the same label the web shop link shows.
 */
export function pieceDisplay(tag: ProductTag): PieceDisplay {
  const target = visualShopTarget(tag);
  const retailerId = target?.retailerId || tag.retailerId;
  const url = target?.url || tag.url;
  const catalogName = getRetailer(retailerId)?.name || detectRetailer(url)?.name;
  const retailer = catalogName || tag.brand.trim() || retailerLabel({ retailerId, url });
  return {
    id: tag.id,
    name: tag.name.trim() || "Piece",
    retailer,
    shopLabel: target?.url ? `Shop ${retailer}` : null,
    url: target?.url ?? null,
  };
}
