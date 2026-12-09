import { CreatorLink } from "@/components/looks/creator-link";
import { useMemo, useRef, useState } from "react";
import { describeLook } from "@/lib/geo/describe";
import { publicUrl } from "@/lib/site/public-url";
import { createPortal } from "react-dom";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { ConsentLookStrip } from "@/components/consent/consent-ui";
import { ChevronLeft, Radio, Share2 } from "lucide-react";
import { toast } from "sonner";
import { AccountSheet } from "@/components/home/account-sheet";
import { HangtagIcon } from "@/components/home/hangtag-icon";
import { LookCanvas } from "@/components/looks/look-canvas";
import { authEnabled } from "@/lib/auth/client";
import { useCurrentUserState, useSettledSessionAction } from "@/lib/auth/use-current-user";
import { ECHO_FROM_KEY, echoKicker, forYouOrder, pieceLine, recordEchoActivation } from "@/lib/home/echo";
import { FEED_LESS_KEY, readStoredIds } from "@/lib/home/follows";
import { useEchoLane } from "@/lib/home/use-echo-lane";
import { markEditOpenedFromLook, shouldUseHistoryBack } from "@/lib/nav/back";
import { StyleViewLink, useStylePin } from "@/components/labels/style-pin-note";
import { FollowButton } from "@/components/home/follow-button";
import { hostFromUrl, recordOutboundShopClick, recordPinTap, acceptPinTap, type FunnelUserState } from "@/lib/looks/funnel";
import { shareChannel } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/runtime";
import { visualShopTarget } from "@/lib/looks/offers";
import { retailerLabel } from "@/lib/looks/retailers";
import { toggleLookSave, useSavedLookIds } from "@/lib/account/library";
import { useResumePendingSave } from "@/lib/looks/use-pending-save";
import { LookShopSheet } from "@/components/looks/look-shop-sheet";
import { PieceThumb } from "@/components/looks/piece-thumb";
import { FadeLayer, useStaggerIn } from "@/components/ds/fade-layer";
import { ImgSlot } from "@/components/ds/img-slot";
import { SkeletonGrid, SkeletonOfferRow } from "@/components/ds/skeleton";
import { shareOrCopy } from "@/lib/looks/share";
import { useLooksStore } from "@/lib/looks/store";
import { useSettingsStore } from "@/lib/settings/store";
import type { Look, ProductTag } from "@/lib/looks/types";
import { useDelayedLoad } from "@/lib/loading/delayed-load";
import { settleLoad } from "@/lib/loading/test-delay";
import { useOverlay } from "@/lib/overlay/use-overlay";
import { chromeLayout } from "@/lib/pwa/use-wide-layout";
import { cn } from "@/lib/utils";

export function WideLook({
  look,
  userState,
  canEdit = false,
}: {
  look: Look;
  userState?: FunnelUserState;
  canEdit?: boolean;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const looks = useLooksStore((s) => s.looks);
  const { user } = useCurrentUserState();
  const runSettled = useSettledSessionAction();
  useResumePendingSave(Boolean(user));
  const savedIds = useSavedLookIds();
  const saved = savedIds.includes(look.id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);


  const feedSavesOn = useSettingsStore((s) => s.feedSaves);
  const feedFreshOn = useSettingsStore((s) => s.feedFresh);
  const freshWindow = useSettingsStore((s) => s.feedFreshWindow);
  const [now] = useState(() => Date.now());
  const deck = useMemo(() => looks.filter((item) => item.imageSrc), [looks]);
  const forYou = useMemo(
    () => forYouOrder(deck, { lessIds: readStoredIds(FEED_LESS_KEY), savedIds, savesOn: feedSavesOn, freshOn: feedFreshOn, now, freshWindow }),
    [deck, feedFreshOn, feedSavesOn, freshWindow, now, savedIds],
  );
  const lane = useEchoLane(look, deck, forYou, { limit: 4 });
  const echo = useMemo(() => lane.slice(0, 4), [lane]);
  const shopLoad = useDelayedLoad(() => settleLoad(look.tags), {
    cacheKey: `shop-panel:${look.id}:${look.tags.map((tag) => tag.id).join(",")}`,
  });
  const echoLoad = useDelayedLoad(() => settleLoad(echo), { cacheKey: `echo-detail:${look.id}` });
  const echoRef = useStaggerIn(`${look.id}:${echoLoad.phase}`);

  const [shopSheetOpen, setShopSheetOpen] = useState(false);
  const [restoreShopFocus, setRestoreShopFocus] = useState(true);
  const pinTapAt = useRef(0);
  const shareRef = useRef<HTMLDivElement>(null);

  useOverlay(shareOpen, shareRef, () => setShareOpen(false));

  function selectPin(id: string | null) {
    setSelectedId(id);
    if (!id) return;
    setRestoreShopFocus(false);
    setShopSheetOpen(true);
    const now = Date.now();
    if (!acceptPinTap(pinTapAt.current, now)) return;
    pinTapAt.current = now;
    openShopSheet();
    setRestoreShopFocus(false);
    recordPinTap({
      chrome: chromeLayout(),
      lookId: look.id,
      tagId: id,
      userState,
    });
    track("pin_tapped", { look_id: look.id });
  }

  function startEcho() {
    runSettled((sessionUser) => {
      if (authEnabled && !sessionUser) {
        setSheetOpen(true);
        return;
      }
      recordEchoActivation(look);
      try {
        sessionStorage.setItem(ECHO_FROM_KEY, look.id);
      } catch {
        // private mode
      }
      void navigate({ to: "/" });
    });
  }

  function openShop(tag: ProductTag, source: "piece_shop" | "shop_look") {
    const target = visualShopTarget(tag);
    if (!target?.url) return false;
    // "noopener" in the features string makes window.open return null even when it worked, so detach the opener by hand.
    const win = window.open(target.url, "_blank");
    if (win) win.opener = null;
    if (!win) return false;
    recordOutboundShopClick({
      chrome: chromeLayout(),
      lookId: look.id,
      offerCount: 1,
      retailerId: target.retailerId,
      source,
      tagId: tag.id,
      urlHost: hostFromUrl(target.url),
      userState,
    });
    return true;
  }

  function shopPiece(tag: ProductTag) {
    if (!visualShopTarget(tag)?.url) {
      toast.message("No close match yet");
      return;
    }
    if (!openShop(tag, "piece_shop")) toast.message("Allow pop-ups to open the shop");
  }

  function save() {
    runSettled((sessionUser) => {
      if (authEnabled && !sessionUser) {
        setSheetOpen(true);
        return;
      }
      void toggleLookSave(sessionUser, look.id)
        .then((next) => {
          if (next === "guest") return;
          track(next ? "look_saved" : "look_unsaved");
          toast.success(next ? "Saved" : "Removed from wardrobe");
        })
        .catch(() => undefined);
    });
  }

  async function share() {
    const url = publicUrl(`/looks/${look.id}`);
    const result = await shareOrCopy({
      title: look.title,
      text: look.caption || `${look.title} on Looktag`,
      url,
      kind: "look",
    });
    track("look_shared", { channel: shareChannel(result) });
    if (result === "copied") toast.success("Link copied");
    else if (result === "shared") toast.success("Shared");
    else toast.message("Share this look", { description: url });
    setShareOpen(false);
  }

  function openShopSheet() {
    setRestoreShopFocus(true);
    setShopSheetOpen(true);
    track("shop_sheet_opened", { look_id: look.id });
  }

  return (
    <div className="wide-look">
      <div className="wide-wrap">
        <div className="wide-lookbar">
          <button
            type="button"
            className="wide-btn wide-btn-ghost"
            aria-label="Back"
            onClick={() => {
              if (typeof window !== "undefined" && shouldUseHistoryBack(window.history.state)) {
                router.history.back();
                return;
              }
              void navigate({ to: "/" });
            }}
          >
            <ChevronLeft className="size-4" />
            Back
          </button>
          <ConsentLookStrip />
        </div>
        <div className="wide-split">
          <div className="wide-plate">
            <LookCanvas
              imageSrc={look.imageSrc}
              title={look.title}
              tags={look.tags}
              crop={look.crop}
              baked={Boolean(look.images?.original)}
              images={look.images}
              sizes="(min-width: 1024px) 40vw, 50vw"
              selectedId={selectedId}
              onSelect={selectPin}
              onHiddenPieces={() => openShopSheet()}
              fit="cover"
              className="wide-plate-canvas"
            />
          </div>
          <aside className="wide-panel" aria-label="Shop">
            <div className="wide-panel-hd">
              <span className="echo-kicker-row">
                {look.userId ? (
                  <CreatorLink userId={look.userId} handle={look.creatorHandle} className="wide-kicker wide-kicker-link">
                    {echoKicker(look)}
                  </CreatorLink>
                ) : (
                  <p className="wide-kicker">{echoKicker(look)}</p>
                )}
                {look.userId ? (
                  <FollowButton creatorId={look.userId} name={look.creator || "this creator"} variant="text-ink" />
                ) : null}
              </span>
              <h1>{look.title || "Untitled look"}</h1>
              <div className="wide-acts">
                <button
                  type="button"
                  className={cn("wide-btn wide-btn-sq wide-btn-ghost", saved && "is-saved")}
                  aria-label={saved ? "Remove saved look" : "Save"}
                  aria-pressed={saved}
                  onClick={save}
                >
                  <HangtagIcon className="size-5" filled={saved} />
                </button>
                <button type="button" className="wide-btn wide-btn-ghost" onClick={startEcho}>
                  <Radio className="size-4" />
                  Echo
                </button>
                <button
                  type="button"
                  className="wide-btn wide-btn-sq wide-btn-ghost"
                  aria-label="Share"
                  aria-expanded={shareOpen}
                  onClick={() => setShareOpen((open) => !open)}
                >
                  <Share2 className="size-5" />
                </button>
                {canEdit ? (
                  <Link
                    to="/looks/$lookId/edit"
                    params={{ lookId: look.id }}
                    className="wide-btn wide-btn-ghost"
                    onClick={() => markEditOpenedFromLook(look.id)}
                  >
                    Edit
                  </Link>
                ) : null}
              </div>
              {shareOpen
                ? createPortal(
                    <div
                      ref={shareRef}
                      className="wide-share"
                      role="dialog"
                      aria-modal="true"
                      aria-label="Share"
                      tabIndex={-1}
                      data-overlay-root=""
                    >
                      <p className="wide-kicker">Share this look</p>
                      <button type="button" className="wide-btn wide-btn-primary wide-btn-block" onClick={() => void share()}>
                        Copy link
                      </button>
                      <button type="button" className="wide-btn wide-btn-ghost wide-btn-block" onClick={() => setShareOpen(false)}>
                        Close
                      </button>
                    </div>,
                    document.body,
                  )
                : null}
            </div>
            <div
              className="wide-panel-bd"
              aria-busy={shopLoad.phase === "skeleton" || shopLoad.phase === "waiting" ? true : undefined}
            >
              <div className="wide-sech">
                <h2>Shop this look</h2>
                <span>{pieceLine(look) || "No pieces"}</span>
              </div>
              {shopLoad.phase === "error" ? (
                <p className="wide-prt">No close match yet</p>
              ) : shopLoad.phase === "skeleton" ? (
                look.tags.map((tag) => <SkeletonOfferRow key={tag.id} />)
              ) : (
                look.tags.map((tag, index) => (
                <WidePieceRow
                  key={tag.id}
                  tag={tag}
                  index={index}
                  lookSrc={look.imageSrc}
                  selected={tag.id === selectedId}
                  onToggle={() => setSelectedId(tag.id === selectedId ? null : tag.id)}
                  onShop={() => shopPiece(tag)}
                />
                ))
              )}
              <p className="geo-summary">
                {describeLook({
                  title: look.title,
                  caption: look.caption,
                  creator: look.creator,
                  pieces: look.tags,
                  categories: look.moods,
                })}
              </p>
            </div>
            <div className="wide-panel-ft">
              <button type="button" className="wide-btn wide-btn-ghost wide-btn-block" onClick={() => (look.tags.length ? openShopSheet() : toast.message("No pieces on this look yet"))}>
                Shop whole look
              </button>
            </div>
          </aside>
        </div>

        <LookShopSheet
          tags={look.tags}
          open={shopSheetOpen}
          onClose={() => setShopSheetOpen(false)}
          onShopPiece={shopPiece}
          lookSrc={look.imageSrc}
          selectedId={selectedId}
          restoreFocus={restoreShopFocus}
        />

        {echo.length > 0 ? (
          <section className="wide-echo echo-lane" aria-label="Echo">
            <div className="wide-echo-hd">
              <p className="wide-kicker">More like this look</p>
              <h2>Echo from {look.title || "this look"}</h2>
            </div>
            {echoLoad.phase === "skeleton" ? (
              <SkeletonGrid count={4} captions />
            ) : (
            <FadeLayer stateKey="echo">
            <div ref={echoRef} className="wide-grid echo-lane echo-stagger">
              {echo.map((item) => (
                <article key={item.id} className="wide-tile echo-tile">
                  <Link to="/looks/$lookId" params={{ lookId: item.id }} className="wide-tile-hit" aria-label={item.title || "Look"}>
                    <ImgSlot src={item.imageSrc} alt="" slotClassName="img-slot-fill" />
                  </Link>
                  <div className="wide-tile-cap">
                    <p className="wide-kicker">{echoKicker(item)}</p>
                    <h3>{item.title || "Untitled look"}</h3>
                    <div className="wide-tile-row">
                      <span>{pieceLine(item)}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            </FadeLayer>
            )}
          </section>
        ) : null}
      </div>
      <AccountSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        intent="save"
        pendingSave={look.id}
        title="Sign in to save"
        description=""
        primary="Continue with email"
        secondary="Cancel"
      />
    </div>
  );
}

/** One piece in the desktop panel. A Style-linked pin shows the Style name and House, with a ghost View Style beside Shop. */
function WidePieceRow({
  tag,
  index,
  lookSrc,
  selected,
  onToggle,
  onShop,
}: {
  tag: ProductTag;
  index: number;
  lookSrc: string;
  selected: boolean;
  onToggle: () => void;
  onShop: () => void;
}) {
  const stylePin = useStylePin(tag.styleId);
  const target = visualShopTarget(tag);
  const pieceName = tag.name || "Piece";
  return (
    <div className={cn("wide-prow", selected && "is-on")}>
      <button
        type="button"
        className="wide-prow-hit"
        aria-label={`Spotlight piece ${index + 1}, ${pieceName}`}
        onClick={onToggle}
      >
        <span className="wide-pn">{index + 1}</span>
        <PieceThumb lookSrc={lookSrc} x={tag.x} y={tag.y} className="wide-pth" />
        <span className="wide-ptx">
          <span className="wide-pnm">{stylePin ? stylePin.styleName : pieceName}</span>
          <span className="wide-prt">
            {stylePin ? stylePin.houseName : target ? retailerLabel(tag) : "No close match yet"}
          </span>
        </span>
      </button>
      <div className="wide-prow-acts">
        {target ? (
          <button
            type="button"
            className="wide-btn wide-btn-primary"
            aria-label={`Shop ${pieceName}`}
            onClick={onShop}
          >
            Shop
          </button>
        ) : null}
        {stylePin ? <StyleViewLink pin={stylePin} /> : null}
      </div>
    </div>
  );
}
