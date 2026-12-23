import { useRef } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, X } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useStylePin } from "@/components/labels/style-pin-note";
import { FitNoteLine } from "@/components/looks/fit-note";
import { PieceThumb } from "@/components/looks/piece-thumb";
import { FadeLayer } from "@/components/ds/fade-layer";
import { SkeletonOfferRow } from "@/components/ds/skeleton";
import { useDelayedLoad } from "@/lib/loading/delayed-load";
import { settleLoad } from "@/lib/loading/test-delay";
import { visualShopTarget } from "@/lib/looks/offers";
import { useOverlay } from "@/lib/overlay/use-overlay";
import { retailerLabel } from "@/lib/looks/retailers";
import type { ProductTag } from "@/lib/looks/types";
import { cn } from "@/lib/utils";

type LookShopSheetProps = {
  tags: ProductTag[];
  open: boolean;
  onClose: () => void;
  onShopPiece: (tag: ProductTag) => void;
  /** The sheet is the whole-look shop; a footer action is only offered where a surface asks for one. */
  onShopWhole?: () => void;
  phoneWholeLook?: boolean;
  lookSrc?: string;
  selectedId?: string | null;
  /** Pin-opened sheets leave focus for the piece card. Shop-button sheets return it to the button. */
  restoreFocus?: boolean;
};

/**
 * `Shop this look` (Look/3): a sheet that slides up inside the look plate, so it always sits above the 4-tab bar.
 * One Shop per piece, never a price. A Style-linked piece shows its Style name and House with a ghost View Style.
 */
export function LookShopSheet({
  tags,
  open,
  onClose,
  onShopPiece,
  onShopWhole,
  phoneWholeLook = false,
  lookSrc,
  selectedId,
  restoreFocus = true,
}: LookShopSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const tagsRef = useRef(tags);
  tagsRef.current = tags;
  const offers = useDelayedLoad(
    () => (open ? settleLoad(tagsRef.current) : new Promise<ProductTag[]>(() => {})),
    { cacheKey: open ? `shop-sheet:${tags.map((tag) => tag.id).join(",")}` : "shop-sheet:closed" },
  );

  /** Focus moves into the sheet on open and returns to the control that opened it on close. */
  useOverlay(open, sheetRef, onClose, {
    returnTo: () => document.querySelector<HTMLElement>(".look-plate-shop, .look-plate-shop-whole"),
    restoreFocus,
  });

  if (!open) return null;

  return createPortal(
    <div className="look-sheet-host">
      <div className="look-sheet-scrim" aria-hidden onClick={onClose} />
      <div
        ref={sheetRef}
        className="look-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Shop this look"
        tabIndex={-1}
        data-overlay-root=""
        data-guest-shop="ok"
      >
        <span className="look-sheet-grab" aria-hidden />
        <button type="button" className="look-sheet-x" aria-label="Close" onClick={onClose}>
          <X className="size-4" />
        </button>
        <h2 className="look-sheet-title">Shop this look</h2>
        <p className="look-sheet-sub">
          No account needed. One Shop per piece, straight to the live page.
        </p>
        <FadeLayer stateKey={offers.phase === "skeleton" ? "skeleton" : "rows"}>
        <ul className="look-sheet-list" aria-busy={offers.phase === "skeleton" || offers.phase === "waiting"}>
          {offers.phase === "error" ? (
            <li className="look-sheet-row">
              <span className="look-sheet-meta">No close match yet</span>
            </li>
          ) : offers.phase === "skeleton" ? (
            tags.map((tag) => (
              <li key={tag.id}>
                <SkeletonOfferRow />
              </li>
            ))
          ) : (
            tags.map((tag, index) => (
              <SheetRow
                key={tag.id}
                tag={tag}
                index={index}
                lookSrc={lookSrc}
                selected={tag.id === selectedId}
                onShop={() => onShopPiece(tag)}
              />
            ))
          )}
        </ul>
        </FadeLayer>
        {onShopWhole ? (
          <button
            type="button"
            className={`look-sheet-whole${phoneWholeLook ? " look-sheet-whole-phone" : ""}`}
            onClick={onShopWhole}
          >
            {phoneWholeLook ? (
              <>Shop whole look · {tags.length} {tags.length === 1 ? "piece" : "pieces"}</>
            ) : (
              <>Shop whole look</>
            )}
          </button>
        ) : null}
        <p className="look-sheet-count">
          {tags.length} {tags.length === 1 ? "piece" : "pieces"} total
        </p>
      </div>
    </div>,
    document.body,
  );
}

function SheetRow({
  tag,
  index,
  lookSrc,
  selected,
  onShop,
}: {
  tag: ProductTag;
  index: number;
  lookSrc?: string;
  selected?: boolean;
  onShop: () => void;
}) {
  const stylePin = useStylePin(tag.styleId);
  const target = visualShopTarget(tag);
  const pieceName = tag.name.trim() || "Piece";
  const retailer = target ? retailerLabel({ retailerId: target.retailerId, url: target.url }) : "";
  const title = stylePin ? stylePin.styleName : pieceName;
  const sub = stylePin ? stylePin.houseName : target ? retailer : "No close match yet";
  const shop = target ? (
    <a
      className="look-sheet-shop"
      aria-label={`Shop ${pieceName}`}
      href={target.url}
      target="_blank"
      rel="noreferrer"
      onClick={(event) => {
        event.preventDefault();
        onShop();
      }}
    >
      Shop
      <ExternalLink className="size-3.5" />
    </a>
  ) : null;
  return (
    <li className={cn("look-sheet-row", selected && "is-on")} aria-current={selected ? "true" : undefined} data-style={stylePin ? "true" : undefined}>
      <span className="look-sheet-num">{index + 1}</span>
      <PieceThumb lookSrc={lookSrc} x={tag.x} y={tag.y} className="look-sheet-thumb" />
      <span className="look-sheet-text">
        <span className="look-sheet-name">{title}</span>
        <span className="look-sheet-meta">{sub}</span>
        <FitNoteLine note={tag.fitNote} className="look-sheet-meta" />
      </span>
      {stylePin ? (
        <span className="look-sheet-acts">
          {shop}
          <Link
            to="/houses/$labelId/$collectionId/$styleId"
            params={{ labelId: stylePin.labelId, collectionId: stylePin.lineSlug, styleId: stylePin.styleId }}
            className="look-sheet-view"
          >
            View Style
          </Link>
        </span>
      ) : (
        shop
      )}
    </li>
  );
}
