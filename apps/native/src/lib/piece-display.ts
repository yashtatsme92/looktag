import { parsePrice, retailerLabel, visualShopTarget } from "@looktag/shared";
import type { ProductTag } from "@looktag/shared";

export type PieceDisplay = {
  id: string;
  name: string;
  priceLabel: string;
  retailer: string;
  shopLabel: string | null;
  url: string | null;
};

/** Same currency formatting the web shop uses, driven by shared parsePrice. */
export function formatOfferPrice(price: string, currency = "EUR"): string {
  const amount = parsePrice(price);
  if (!(amount > 0)) return "";
  const code = currency || "EUR";
  const locale = code === "EUR" ? "de-DE" : code === "GBP" ? "en-GB" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount} ${code}`;
  }
}

/**
 * Piece row for look detail.
 * The shop URL is the worn page, else the first live offer (visualShopTarget).
 * The link text is "Shop {retailer}", the same label the web shop link shows.
 */
export function pieceDisplay(tag: ProductTag): PieceDisplay {
  const target = visualShopTarget(tag);
  const matched = target ? tag.offers?.find((offer) => offer.url === target.url) : undefined;
  const price = matched?.price || tag.price;
  const currency = matched?.currency || tag.currency || "EUR";
  const retailer = target
    ? retailerLabel({ retailerId: target.retailerId, url: target.url })
    : retailerLabel({ retailerId: tag.retailerId, url: tag.url });
  return {
    id: tag.id,
    name: tag.name.trim() || "Piece",
    priceLabel: formatOfferPrice(price, currency),
    retailer,
    shopLabel: target?.url ? `Shop ${retailerLabel({ retailerId: target.retailerId, url: target.url })}` : null,
    url: target?.url ?? null,
  };
}
