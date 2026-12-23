import { useState } from "react";
import { ChevronDown, ExternalLink, Search, Trash2 } from "lucide-react";
import { Field } from "@/components/ds";
import { PieceThumb } from "@/components/looks/piece-thumb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { hostFromUrl, recordOutboundShopClick, type FunnelUserState } from "@/lib/looks/funnel";
import { cheapestOffer, removeOffer, sortedOffers, wornLink } from "@/lib/looks/offers";
import { detectRetailer, retailerLabel } from "@/lib/looks/retailers";
import { chromeLayout } from "@/lib/pwa/use-wide-layout";
import type { ProductTag } from "@/lib/looks/types";
import { FIT_NOTE_MAX_LENGTH } from "@/lib/looks/offers";
import { cn } from "@/lib/utils";

type TagFormProps = {
  tag: ProductTag;
  index: number;
  compact?: boolean;
  guided?: boolean;
  lookSrc?: string;
  onChange: (tag: ProductTag) => void;
  onRemove: () => void;
  onSearch: () => void;
  searching?: boolean;
  userState?: FunnelUserState;
};

export function TagForm({
  tag,
  index,
  compact,
  guided,
  lookSrc,
  onChange,
  onRemove,
  onSearch,
  searching,
  userState,
}: TagFormProps) {
  const [manualOpen, setManualOpen] = useState(Boolean(tag.wornUrl));
  const offers = sortedOffers(tag);
  const cheap = cheapestOffer(tag);
  const worn = wornLink(tag);

  function patch(partial: Partial<ProductTag>) {
    onChange({ ...tag, ...partial });
  }

  return (
    <div className="flex flex-col gap-3">
      {guided ? (
        <>
          <Field label="What is it?" htmlFor={`name-${tag.id}`} hint="Colour and garment. Search uses this.">
            <Input
              id={`name-${tag.id}`}
              name={`looktag-piece-${tag.id}`}
              value={tag.name}
              autoComplete="off"
              autoCapitalize="sentences"
              enterKeyHint="search"
              placeholder="White polo shirt"
              onChange={(event) => patch({ name: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  onSearch();
                }
              }}
            />
          </Field>
          <Field label="Brand" htmlFor={`brand-${tag.id}`} hint="Optional.">
            <Input
              id={`brand-${tag.id}`}
              name={`looktag-brand-${tag.id}`}
              value={tag.brand}
              autoComplete="off"
              autoCapitalize="words"
              placeholder="Uniqlo"
              onChange={(event) => patch({ brand: event.target.value })}
            />
          </Field>
          <FitNoteField tag={tag} onChange={onChange} />
        </>
      ) : compact ? (
        <div className="flex items-center gap-2">
          <Input
            id={`name-${tag.id}`}
            value={tag.name}
            autoComplete="off"
            placeholder="Navy wool coat"
            className="flex-1"
            aria-label="Name"
            onChange={(event) => patch({ name: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onSearch();
              }
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onRemove}
            className="size-11 shrink-0 text-destructive"
          >
            <Trash2 className="size-4" />
            <span className="sr-only">Remove</span>
          </Button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="ds-display text-title">Pin {index + 1}</p>
            <Button type="button" variant="ghost" size="sm" onClick={onRemove} className="text-destructive">
              <Trash2 className="size-4" />
              Remove
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name" htmlFor={`name-${tag.id}`}>
              <Input
                id={`name-${tag.id}`}
                value={tag.name}
                autoComplete="off"
                autoFocus={!tag.name}
                placeholder="Navy wool coat"
                onChange={(event) => patch({ name: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    onSearch();
                  }
                }}
              />
            </Field>
            <Field label="Brand" htmlFor={`brand-${tag.id}`}>
              <Input
                id={`brand-${tag.id}`}
                value={tag.brand}
                autoComplete="off"
                placeholder="Optional"
                onChange={(event) => patch({ brand: event.target.value })}
              />
            </Field>
          </div>
          <FitNoteField tag={tag} onChange={onChange} />
        </>
      )}

      {compact ? <FitNoteField tag={tag} onChange={onChange} compact /> : null}

      <Button type="button" onClick={onSearch} disabled={searching}>
        <Search className="size-4" />
        {searching ? "Searching shops…" : offers.length > 0 ? "Search again" : tag.name.trim() ? "Search item" : "Find this piece"}
      </Button>
      {compact || guided ? null : (
        <p className="text-caption leading-relaxed text-muted-foreground">
          Search reads the pin on the photo. Live item pages come from Catalog shops.
        </p>
      )}

      {searching ? (
        <p className="text-sm text-muted-foreground">Comparing Zalando, COS, Zara and more…</p>
      ) : null}

      {offers.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="ds-kicker">Shops</p>
          <ul className="flex flex-col gap-1.5">
            {offers.map((offer) => (
              <li key={offer.id}>
                <div className="flex items-center gap-2 rounded-md border border-border px-3 py-2">
                  <a
                    href={offer.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-w-0 flex-1 items-center gap-2 text-sm"
                    onClick={() =>
                      recordOutboundShopClick({
                        cheapest: false,
                        chrome: chromeLayout(),
                        offerCount: offers.length,
                        retailerId: offer.retailerId,
                        source: "editor_offer",
                        tagId: tag.id,
                        urlHost: hostFromUrl(offer.url),
                        userState,
                      })
                    }
                  >
                    <PieceThumb lookSrc={lookSrc} productSrc={offer.imageUrl} x={tag.x} y={tag.y} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{retailerLabel(offer)}</span>
                    <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                  </a>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-9 px-2 text-destructive"
                      onClick={() => onChange(removeOffer(tag, offer.id))}
                    >
                      <Trash2 className="size-3.5" />
                      <span className="sr-only">Remove listing</span>
                    </Button>
                  </div>
                </li>
            ))}
          </ul>
        </div>
      ) : compact || guided ? null : (
        <p className="rounded-md border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
          No live listings yet. Search, or paste the page you wore below.
        </p>
      )}

      {guided ? (
        <Field
          label="Link you wore"
          htmlFor={`worn-${tag.id}`}
          hint="Optional. Paste the product page, not the shop homepage."
        >
          <Input
            id={`worn-${tag.id}`}
            name={`looktag-worn-${tag.id}`}
            value={tag.wornUrl ?? ""}
            type="url"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="https://www.zalando.de/…"
            onChange={(event) => {
              const url = event.target.value;
              const detected = detectRetailer(url);
              patch({
                wornUrl: url,
                wornRetailerId: detected?.id ?? tag.wornRetailerId,
              });
            }}
          />
        </Field>
      ) : compact && !manualOpen && !tag.wornUrl ? (
        <button
          type="button"
          onClick={() => setManualOpen(true)}
          className="h-11 self-start text-sm text-muted-foreground hover:text-foreground"
        >
          Paste a product page
        </button>
      ) : (
        <div>
          <button
            type="button"
            onClick={() => setManualOpen((open) => !open)}
            className="flex h-11 w-full items-center justify-between text-sm text-muted-foreground hover:text-foreground"
          >
            Paste a product page
            <ChevronDown className={cn("size-4 transition-transform", manualOpen && "rotate-180")} />
          </button>
          {manualOpen ? (
            <Field
              label="As worn"
              htmlFor={`worn-${tag.id}`}
              hint="The item you wore. Shoppers can still open it."
            >
              <Input
                id={`worn-${tag.id}`}
                value={tag.wornUrl ?? ""}
                type="url"
                placeholder="https://www.zalando.de/item-sku.html"
                onChange={(event) => {
                  const url = event.target.value;
                  const detected = detectRetailer(url);
                  patch({
                    wornUrl: url,
                    wornRetailerId: detected?.id ?? tag.wornRetailerId,
                  });
                }}
              />
              {worn?.url && cheap?.url && worn.url !== cheap.url ? (
                <p className="text-caption text-muted-foreground">
                  As worn: {retailerLabel({ retailerId: worn.retailerId, url: worn.url })}
                </p>
              ) : null}
            </Field>
          ) : null}
        </div>
      )}
    </div>
  );
}

function FitNoteField({
  tag,
  onChange,
  compact,
}: {
  tag: ProductTag;
  onChange: (tag: ProductTag) => void;
  compact?: boolean;
}) {
  const input = (
    <Input
      id={`fit-${tag.id}`}
      name={`looktag-fit-${tag.id}`}
      value={tag.fitNote ?? ""}
      maxLength={FIT_NOTE_MAX_LENGTH}
      autoComplete="off"
      autoCapitalize="sentences"
      placeholder="Fit note (e.g. Size S, runs oversized)"
      aria-label="Fit / sizing note"
      onChange={(event) => onChange({ ...tag, fitNote: event.target.value })}
    />
  );
  if (compact) return input;
  return (
    <Field label="Fit / sizing note" htmlFor={`fit-${tag.id}`} hint="Optional.">
      {input}
    </Field>
  );
}
