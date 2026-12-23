import { StyleViewLink, useStylePin } from "@/components/labels/style-pin-note";
import { ShopOffers } from "@/components/looks/shop-offers";
import { FitNoteLine } from "@/components/looks/fit-note";
import { PieceThumb } from "@/components/looks/piece-thumb";
import type { FunnelUserState } from "@/lib/looks/funnel";
import { shopTarget, cheapestOffer, tagOffers } from "@/lib/looks/offers";
import { retailerLabel } from "@/lib/looks/retailers";
import type { ProductTag } from "@/lib/looks/types";
import { cn } from "@/lib/utils";

type ProductListProps = {
  tags: ProductTag[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  shoppable?: boolean;
  lookId?: string;
  /** When true, sticky dock owns the primary Shop CTA — expanded card shows Compare only. */
  primaryInDock?: boolean;
  lookSrc?: string;
  userState?: FunnelUserState;
  /** Private previews must not emit shop events or load retailer-hosted images. */
  privatePreview?: boolean;
};

export function ProductList({
  tags,
  selectedId,
  onSelect,
  shoppable,
  lookId,
  primaryInDock,
  lookSrc,
  userState,
  privatePreview = false,
}: ProductListProps) {
  if (tags.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No pieces tagged yet. Tap the photo, then search.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {tags.map((tag) => (
        <ProductRow
          key={tag.id}
          tag={tag}
          selectedId={selectedId}
          onSelect={onSelect}
          shoppable={shoppable}
          lookId={lookId}
          primaryInDock={primaryInDock}
          lookSrc={lookSrc}
          userState={userState}
          privatePreview={privatePreview}
        />
      ))}
    </ul>
  );
}

function ProductRow({
  tag,
  selectedId,
  onSelect,
  shoppable,
  lookId,
  primaryInDock,
  lookSrc,
  userState,
  privatePreview,
}: { tag: ProductTag } & Omit<ProductListProps, "tags">) {
  const stylePin = useStylePin(tag.styleId);
  const selected = tag.id === selectedId;
  const target = shopTarget(tag);
  const shops = tagOffers(tag).filter((offer) => offer.url);
  const labels = [
    ...new Set(
      [
        tag.brand,
        ...(shops.length ? shops.map((offer) => retailerLabel(offer)) : [retailerLabel(tag)]),
      ].filter(Boolean),
    ),
  ];
  const cheap = cheapestOffer(tag);
  return (
    <li key={tag.id}>
      <div
        className={cn(
          "w-full rounded-xl border bg-card text-left transition-[border-color,box-shadow] duration-150",
          selected ? "border-foreground shadow-[var(--shadow-border)]" : "border-border",
          selected ? "p-3" : "px-3 py-2",
        )}
      >
        <button
          type="button"
          onClick={() => onSelect?.(tag.id)}
          className={cn(
            "flex w-full items-center gap-3 text-left",
            selected ? "items-start" : "min-h-11",
          )}
        >
          <PieceThumb
            lookSrc={lookSrc}
            x={tag.x}
            y={tag.y}
            productSrc={privatePreview ? undefined : cheap?.imageUrl}
            size="sm"
          />
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                "block font-medium leading-snug [overflow-wrap:anywhere]",
                !selected && "line-clamp-2",
              )}
            >
              {stylePin ? stylePin.styleName : tag.name || "Untitled piece"}
            </span>
            <span className="mt-0.5 block text-sm leading-snug text-muted-foreground [overflow-wrap:anywhere]">
              {stylePin ? stylePin.houseName : labels.join(" · ")}
            </span>
            <FitNoteLine note={tag.fitNote} />
          </span>
        </button>
        {shoppable && selected && target?.url ? (
          <ShopOffers
            tag={tag}
            lookId={lookId}
            mode={primaryInDock ? "compare" : "shop"}
            userState={userState}
            trackClicks={!privatePreview}
          />
        ) : null}
        {selected && stylePin ? (
          <div className="mt-2">
            <StyleViewLink pin={stylePin} />
          </div>
        ) : null}
      </div>
    </li>
  );
}
