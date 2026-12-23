import { shopOutHref } from "@/lib/looks/shop-out";
import { CreatorLink } from "@/components/looks/creator-link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { describeLook } from "@/lib/geo/describe";
import { createPortal } from "react-dom";
import { useNavigate, useRouter, Link } from "@tanstack/react-router";
import { ChevronLeft, Pencil, Radio, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { AccountSheet } from "@/components/home/account-sheet";
import { FollowButton } from "@/components/home/follow-button";
import { HangtagIcon } from "@/components/home/hangtag-icon";
import { StyleViewLink, useStylePin } from "@/components/labels/style-pin-note";
import { ConsentLookStrip } from "@/components/consent/consent-ui";
import { LookGallery } from "@/components/looks/look-gallery";
import { EchoLaneSection } from "@/components/looks/echo-lane-section";
import { escapeClosesLane, useLookEcho } from "@/components/looks/use-look-echo";
import { LookShopSheet } from "@/components/looks/look-shop-sheet";
import { FitNoteLine } from "@/components/looks/fit-note";
import { ShareSheet } from "@/components/looks/share-sheet";
import { LookReportAction } from "@/components/ugc/look-report-action";
import { PieceThumb } from "@/components/looks/piece-thumb";
import { echoKicker, forYouOrder, pieceLine, recordEchoActivation } from "@/lib/home/echo";
import { FEED_LESS_KEY, readStoredIds } from "@/lib/home/follows";
import { useEchoLane } from "@/lib/home/use-echo-lane";
import { refineLane } from "@/lib/home/engagement";
import { useDelayedLoad } from "@/lib/loading/delayed-load";
import { settleLoad } from "@/lib/loading/test-delay";
import { leaveLookDetail, markEditOpenedFromLook } from "@/lib/nav/back";
import { authEnabled } from "@/lib/auth/client";
import { useCurrentUserState, useSettledSessionAction } from "@/lib/auth/use-current-user";
import { hostFromUrl, recordOutboundShopClick, recordPinTap, acceptPinTap, type FunnelUserState } from "@/lib/looks/funnel";
import { track } from "@/lib/analytics/runtime";
import { tagOffers, visualShopTarget } from "@/lib/looks/offers";
import { nudgeCardForPointer, pinCardPointer, placePinCard, type PinPointer } from "@/lib/looks/pin-card";
import { useOverlay } from "@/lib/overlay/use-overlay";
import { retailerLabel } from "@/lib/looks/retailers";
import { toggleLookSave, useSavedLookIds } from "@/lib/account/library";
import { useResumePendingSave } from "@/lib/looks/use-pending-save";
import { useConsentLookDock } from "@/components/consent/consent-ui";
import { bindLookShop } from "@/lib/consent/look-shop";
import { firstShopTag, plateShowsBarShop, shopWholeOpensSheet } from "@/lib/looks/shop-whole";
import { lookShareUrl } from "@/lib/looks/share";
import { useLooksStore } from "@/lib/looks/store";
import type { Look, ProductTag } from "@/lib/looks/types";
import { chromeLayout, useChromeLayout } from "@/lib/pwa/use-wide-layout";
import { useSettingsStore } from "@/lib/settings/store";
import { recordPieceSaves, trackPieceTap } from "@/lib/looks/piece-tracking";

const FLAG_PHONE_QUERY = "(max-width: 767px)";

/** The Shop whole look flag applies below 768px (native app always counts as phone). */
function useFlagPhone() {
  const [phone, setPhone] = useState(true);
  useLayoutEffect(() => {
    const query = window.matchMedia(FLAG_PHONE_QUERY);
    const sync = () => setPhone(query.matches || document.documentElement.classList.contains("native-app"));
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return phone;
}

export function LookPlate({
  look,
  userState,
  canEdit = false,
}: {
  look: Look;
  userState?: FunnelUserState;
  canEdit?: boolean;
}) {
  const router = useRouter();
  const navigate = useNavigate();
  const { user } = useCurrentUserState();
  const runSettled = useSettledSessionAction();
  useResumePendingSave(Boolean(user));
  const savedIds = useSavedLookIds();
  const saved = savedIds.includes(look.id);
  const echo = useLookEcho(look.id);
  const deckLooks = useLooksStore((s) => s.looks);
  const feedSavesOn = useSettingsStore((s) => s.feedSaves);
  const feedFreshOn = useSettingsStore((s) => s.feedFresh);
  const freshWindow = useSettingsStore((s) => s.feedFreshWindow);
  const feedTrailOn = useSettingsStore((s) => s.feedEchoTrail);
  const [rankedAt] = useState(() => Date.now());
  const deck = useMemo(() => deckLooks.filter((item) => item.imageSrc), [deckLooks]);
  const forYou = useMemo(
    () => forYouOrder(deck, { lessIds: readStoredIds(FEED_LESS_KEY), savedIds, savesOn: feedSavesOn, freshOn: feedFreshOn, now: rankedAt, freshWindow }),
    [deck, feedFreshOn, feedSavesOn, freshWindow, rankedAt, savedIds],
  );
  const ranked = useEchoLane(look, deck, forYou, { enabled: echo.open, limit: 8 });
  const refined = useMemo(() => echo.trail.reduce((list, chip) => refineLane(list, chip), ranked), [echo.trail, ranked]);
  const echoLoad = useDelayedLoad(() => (echo.open ? settleLoad(refined) : Promise.resolve(refined)), {
    cacheKey: `echo-look:${look.id}:${echo.open ? echo.trail.join("|") : "closed"}`,
    trackScroll: false,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [shopSheetOpen, setShopSheetOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [restoreShopFocus, setRestoreShopFocus] = useState(true);
  const feedFollow = useSettingsStore((s) => s.feedFollow);
  const shopWholeLookPhone = useSettingsStore((s) => s.shopWholeLookPhone);
  const flagPhone = useFlagPhone();
  const chrome = useChromeLayout();
  const tablet = chrome === "tablet";
  const [followOpen, setFollowOpen] = useState(false);
  /** Below 768px the sheet footer shows Shop whole look only when the flag is on. Wider layouts keep the sheet. */
  const showShopWhole = !flagPhone || shopWholeLookPhone;



  const swipeRef = useRef<number | null>(null);
  const plateRef = useRef<HTMLDivElement>(null);
  const shareBtnRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const pinOpenerRef = useRef<HTMLElement | null>(null);
  const pinTapAt = useRef(0);
  const lastIndexRef = useRef(0);
  const [plateSize, setPlateSize] = useState({ w: 0, h: 0, top: 0 });
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(null);
  const [pointer, setPointer] = useState<PinPointer | null>(null);
  const focus = look.tags.find((tag) => tag.id === selectedId) ?? look.tags[0] ?? null;
  const spotlight = selectedId ? (look.tags.find((tag) => tag.id === selectedId) ?? null) : null;
  const spotlightIndex = spotlight ? look.tags.indexOf(spotlight) : -1;
  const stylePin = useStylePin(spotlight?.styleId);
  const spotlightTarget = spotlight ? visualShopTarget(spotlight) : null;

  /** Swipe the piece card to move to the next or previous pin. */
  function stepSpotlight(direction: 1 | -1) {
    if (look.tags.length < 2 || spotlightIndex < 0) return;
    const next = (spotlightIndex + direction + look.tags.length) % look.tags.length;
    setSelectedId(look.tags[next].id);
  }
  const kicker = echoKicker(look);

  /** Closes the spotlight and hands focus back to the pin that opened it. */
  const dismiss = useCallback(() => {
    setSelectedId(null);
    const pin = plateRef.current?.querySelectorAll<HTMLElement>(".tag-pin")[lastIndexRef.current];
    if (pin) requestAnimationFrame(() => pin.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    if (spotlightIndex >= 0) lastIndexRef.current = spotlightIndex;
  }, [spotlightIndex]);

  useEffect(() => {
    const node = plateRef.current;
    if (!node) return;
    const frame = node.querySelector<HTMLElement>(".look-plate-canvas");
    if (!frame) return;
    const read = () => {
      const rect = frame.getBoundingClientRect();
      setPlateSize({ w: rect.width, h: rect.height, top: rect.top });
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(frame);
    window.addEventListener("scroll", read, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", read);
    };
  }, []);

  /** Move focus into the card when it opens, and keep it clear of every other pin. */
  const hasSpotlight = Boolean(spotlight);
  useEffect(() => {
    if (hasSpotlight) cardRef.current?.focus({ preventScroll: true });
  }, [hasSpotlight]);

  useLayoutEffect(() => {
    if (!selectedId) {
      pinOpenerRef.current = null;
    } else if (!pinOpenerRef.current && document.activeElement instanceof HTMLElement) {
      pinOpenerRef.current = document.activeElement;
    }
    const plate = plateRef.current;
    const card = cardRef.current;
    if (!plate || !card || !selectedId || plateSize.w === 0) {
      setCardPos(null);
      setPointer(null);
      return;
    }
    const imageFrame = plate.querySelector<HTMLElement>(".look-plate-canvas");
    if (!imageFrame) return;
    const plateRect = imageFrame.getBoundingClientRect();
    const pins = [...imageFrame.querySelectorAll<HTMLElement>(".tag-pin[data-tag-id]")].flatMap((node) => {
      const id = node.dataset.tagId;
      if (!id) return [];
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return [];
      return [{ id, x: rect.left + rect.width / 2 - plateRect.left, y: rect.top + rect.height / 2 - plateRect.top }];
    });
    const bar = plate.querySelector<HTMLElement>(".look-plate-bar");
    const cardRect = card.getBoundingClientRect();
    const inset = {
      top: (bar?.getBoundingClientRect().bottom ?? plateRect.top + 72) - plateRect.top + 4,
      bottom: 16,
    };
    const placed = placePinCard({
      pins,
      selectedId,
      plate: { w: plateRect.width, h: plateRect.height },
      card: { w: cardRect.width, h: cardRect.height },
      inset,
      margin: 16,
      pinRadius: 22,
      fixedX: plateRect.width < 768,
    });
    const selectedNode = imageFrame.querySelector<HTMLElement>('.tag-pin[aria-pressed="true"]');
    const selectedRect = selectedNode?.getBoundingClientRect();
    let rect = { left: placed.left, top: placed.top, w: cardRect.width, h: cardRect.height };
    let nextPointer: PinPointer | null = null;
    if (selectedRect && plateRect.width >= 768) {
      const selectedPin = {
        x: selectedRect.left + selectedRect.width / 2 - plateRect.left,
        y: selectedRect.top + selectedRect.height / 2 - plateRect.top,
      };
      const margin = 16;
      rect = nudgeCardForPointer(
        rect,
        selectedPin,
        {
          minLeft: margin,
          maxLeft: Math.max(margin, plateRect.width - rect.w - margin),
          minTop: inset.top,
          maxTop: Math.max(inset.top, plateRect.height - margin - rect.h),
        },
        pins.filter((pin) => pin.id !== selectedId),
      );
      const geometry = pinCardPointer(rect, selectedPin);
      if (geometry.size >= 1) {
        const borderLeft = parseFloat(getComputedStyle(card).borderLeftWidth) || 0;
        const borderTop = parseFloat(getComputedStyle(card).borderTopWidth) || 0;
        const toLocal = (x: number, y: number) => ({ x: x - rect.left - borderLeft, y: y - rect.top - borderTop });
        const origin = toLocal(geometry.left, geometry.top);
        const leader = geometry.leader
          ? (() => {
              const start = toLocal(geometry.leader.x1, geometry.leader.y1);
              const end = toLocal(geometry.leader.x2, geometry.leader.y2);
              return { x1: start.x, y1: start.y, x2: end.x, y2: end.y };
            })()
          : null;
        nextPointer = {
          edge: geometry.edge,
          size: geometry.size,
          left: origin.x,
          top: origin.y,
          leader,
        };
      }
    }
    setCardPos({ top: plateRect.top + rect.top, left: plateRect.left + rect.left });
    setPointer(nextPointer);
  }, [selectedId, shopSheetOpen, look.tags, plateSize.w, plateSize.h, plateSize.top]);

  useOverlay(Boolean(selectedId) && !sheetOpen && !shopSheetOpen && !shareOpen, cardRef, () => setSelectedId(null), {
    returnTo: () => {
      const opener = pinOpenerRef.current;
      if (opener?.isConnected) return opener;
      return plateRef.current?.querySelector<HTMLElement>(".tag-pin") ?? null;
    },
  });

  /** Esc, arrow keys and taps on the bare plate act on this plate only, never on the whole document. */
  function onPlateKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!selectedId) return;
    // React bubbles events out of portals (the account sheet); only keys typed inside the plate's own DOM belong here.
    if (event.defaultPrevented || sheetOpen || shopSheetOpen || shareOpen) return;
    if (!(event.target instanceof Node) || (!event.currentTarget.contains(event.target) && !cardRef.current?.contains(event.target))) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      dismiss();
    } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      stepSpotlight(event.key === "ArrowRight" ? 1 : -1);
    }
  }

  function onPlatePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!selectedId) return;
    const target = event.target as Element | null;
    if (!target?.closest(".look-plate-canvas")) return;
    if (target.closest(".tag-pin, .look-plate-piece")) return;
    setSelectedId(null);
  }

  function selectPin(id: string | null) {
    setShareOpen(false);
    setSelectedId(id);
    if (!id) return;
    setRestoreShopFocus(false);
    setShopSheetOpen(true);
    const now = Date.now();
    if (!acceptPinTap(pinTapAt.current, now)) return;
    pinTapAt.current = now;
    openShopSheet(true);
    setRestoreShopFocus(false);
    recordPinTap({
      chrome: chromeLayout(),
      lookId: look.id,
      tagId: id,
      userState,
    });
    const piece = look.tags.find((tag) => tag.id === id);
    trackPieceTap(look, piece);
  }

  function startEcho() {
    recordEchoActivation(look);
    track("echo_used");
    echo.openLane();
  }

  const closeEchoRef = useRef(echo.closeLane);
  closeEchoRef.current = echo.closeLane;
  useEffect(() => {
    if (!echo.open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!escapeClosesLane(event)) return;
      event.preventDefault();
      closeEchoRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [echo.open]);

  function save() {
    runSettled((sessionUser) => {
      if (authEnabled && !sessionUser) {
        setShareOpen(false);
        setSheetOpen(true);
        return;
      }
      void toggleLookSave(sessionUser, look.id)
        .then((next) => {
          if (next === "guest") return;
          track(next ? "look_saved" : "look_unsaved");
          if (next) recordPieceSaves(look);
          toast.success(next ? "Saved" : "Removed from wardrobe");
        })
        .catch(() => undefined);
    });
  }

  function openShare() {
    setSelectedId(null);
    setShopSheetOpen(false);
    setSheetOpen(false);
    setShareOpen(true);
  }

  function closeShare() {
    setShareOpen(false);
  }

  useEffect(() => {
    setShareOpen(false);
  }, [look.id]);

  function shop(tag: ProductTag) {
    const target = visualShopTarget(tag);
    if (!target?.url) {
      toast.message("No shop for this piece yet");
      return;
    }
    // "noopener" in the features string makes window.open return null even when it worked, so detach the opener by hand.
    const win = window.open(shopOutHref(look.id, tag.id, "look_page", target.url) ?? target.url, "_blank");
    if (win) win.opener = null;
    if (!win) {
      toast.message("Allow pop-ups to open the shop");
      return;
    }
    recordOutboundShopClick({
      chrome: chromeLayout(),
      lookId: look.id,
      offerCount: 1,
      retailerId: target.retailerId,
      source: "piece_shop",
      tagId: tag.id,
      urlHost: hostFromUrl(target.url),
      userState,
    });
  }

  /** One destination per tap: the first pin that has a visual shop target. */
  function shopWholeLook() {
    const first = firstShopTag(look.tags);
    if (!first) {
      toast.message("No close match yet");
      return;
    }
    shop(first.tag);
  }

  /** `Shop this look`: the sheet lists every piece. Tablet keeps the pin card open underneath it. */
  function openShopSheet(keepSelection = false) {
    setShareOpen(false);
    if (!keepSelection) setSelectedId(null);
    setRestoreShopFocus(true);
    setShopSheetOpen(true);
    track("shop_sheet_opened", { look_id: look.id });
  }

  const consentLookDock = useConsentLookDock();
  const openShopRef = useRef(openShopSheet);
  openShopRef.current = openShopSheet;
  useEffect(() => {
    return bindLookShop(() => {
      if (look.tags.length) openShopRef.current(Boolean(spotlight) && !flagPhone);
      else toast.message("No pieces on this look yet");
    });
  }, [look.tags.length, spotlight, flagPhone]);

  return (
    <div
      className="look-plate"
      ref={plateRef}
      data-sheet={shopSheetOpen ? "open" : undefined}
      data-follow={followOpen ? "open" : undefined}
      onKeyDown={onPlateKeyDown}
      onPointerDown={onPlatePointerDown}
    >
      {tablet ? <ConsentLookStrip /> : null}
      <div className="look-plate-stage">
      <LookGallery
        look={look}
        frame="plate"
        sizes="(min-width: 768px) 50vw, 100vw"
        selectedId={selectedId}
        onSelect={selectPin}
        onStepPin={stepSpotlight}
        onHiddenPieces={() => openShopSheet(false)}
        fit="cover"
        className="look-plate-canvas"
      />
      {spotlight && !shopSheetOpen ? <div className="look-plate-vignette" aria-hidden /> : null}
      {spotlight && !followOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={cardRef}
              className="look-plate-piece"
              style={
                cardPos
                  ? {
                      position: "fixed",
                      top: cardPos.top,
                      left: cardPos.left,
                      right: "auto",
                      width: plateSize.w > 0 && plateSize.w < 768 ? plateSize.w - 32 : undefined,
                      zIndex: shopSheetOpen ? 1 : 80,
                      visibility: shopSheetOpen ? "hidden" : undefined,
                      pointerEvents: shopSheetOpen ? "none" : undefined,
                    }
                  : {
                      position: "fixed",
                      top: "54%",
                      left: "1rem",
                      right: "1rem",
                      zIndex: shopSheetOpen ? 1 : 80,
                      visibility: shopSheetOpen ? "hidden" : undefined,
                      pointerEvents: shopSheetOpen ? "none" : undefined,
                    }
              }
              tabIndex={-1}
              role="dialog"
              aria-label="Selected piece"
              aria-hidden={shopSheetOpen ? true : undefined}
              data-overlay-root=""
              onPointerDown={(event) => {
                swipeRef.current = event.clientX;
              }}
              onPointerUp={(event) => {
                const start = swipeRef.current;
                swipeRef.current = null;
                if (start === null) return;
                const dx = event.clientX - start;
                if (Math.abs(dx) > 48) stepSpotlight(dx < 0 ? 1 : -1);
              }}
            >
              {pointer ? (
                <>
                  {pointer.leader ? (
                    <span
                      className="look-plate-pointer-leader"
                      aria-hidden
                      style={{
                        left: pointer.leader.x1,
                        top: pointer.leader.y1,
                        width: Math.hypot(pointer.leader.x2 - pointer.leader.x1, pointer.leader.y2 - pointer.leader.y1),
                        transform: `rotate(${Math.atan2(pointer.leader.y2 - pointer.leader.y1, pointer.leader.x2 - pointer.leader.x1)}rad)`,
                      }}
                    />
                  ) : null}
                  <span
                    className="look-plate-pointer"
                    data-edge={pointer.edge}
                    aria-hidden
                    style={{ width: pointer.size, height: pointer.size, left: pointer.left, top: pointer.top }}
                  />
                </>
              ) : null}
              <div className="look-plate-piece-row">
                <PieceThumb
                  lookSrc={look.imageSrc}
                  x={spotlight.x}
                  y={spotlight.y}
                  productSrc={tagOffers(spotlight).find((offer) => offer.imageUrl)?.imageUrl}
                  size="md"
                />
                <div className="look-plate-piece-text">
                  {stylePin ? (
                    <>
                      <span className="look-plate-piece-name">{stylePin.styleName}</span>
                      <span className="look-plate-piece-retailer">{stylePin.houseName}</span>
                    </>
                  ) : (
                    <>
                      <span className="look-plate-piece-name">{spotlight.name || "Piece"}</span>
                      <span className="look-plate-piece-retailer">
                        {spotlightTarget ? retailerLabel(spotlight) : "No close match yet"}
                      </span>
                    </>
                  )}
                  <FitNoteLine note={spotlight.fitNote} className="look-plate-piece-retailer" />
                </div>
                <button type="button" className="look-plate-piece-x" aria-label="Dismiss" onClick={dismiss}>
                  <X className="size-4" />
                </button>
              </div>
              {stylePin || spotlightTarget ? (
                <div className="look-plate-piece-actions">
                  {spotlightTarget ? (
                    <button
                      type="button"
                      className="look-plate-piece-shop"
                      aria-label={`Shop ${spotlight.name || "piece"}`}
                      onClick={() => shop(spotlight)}
                    >
                      Shop
                    </button>
                  ) : null}
                  {stylePin ? <StyleViewLink pin={stylePin} className="look-plate-piece-view" /> : null}
                </div>
              ) : null}
            </div>,
            document.body,
          )
        : null}
      <header className="look-plate-bar">
        <button
          type="button"
          className={tablet ? "look-plate-glass look-plate-back" : "look-plate-glass"}
          aria-label="Back"
          onClick={() => {
            leaveLookDetail({
              historyState: typeof window === "undefined" ? null : window.history.state,
              router,
              navigate,
            });
          }}
        >
          <ChevronLeft className="size-6" />
          {tablet ? <span>Back</span> : null}
        </button>
        <div className="look-plate-bar-actions">
          {tablet ? (
            <>
              <button
                type="button"
                className="look-plate-glass"
                aria-label={saved ? "Saved" : "Save"}
                aria-pressed={saved}
                onClick={save}
              >
                <HangtagIcon className="size-5" filled={saved} />
              </button>
              <button
                type="button"
                className="look-plate-glass look-plate-echo"
                ref={echo.echoRef}
                aria-label="Echo"
                aria-expanded={echo.open}
                onClick={startEcho}
              >
                <Radio className="size-5" />
              </button>
              <button
                type="button"
                className="look-plate-glass"
                aria-label="Share"
                aria-expanded={shareOpen}
                ref={shareBtnRef}
                onClick={openShare}
              >
                <Share2 className="size-5" />
              </button>
              {canEdit ? (
                <Link
                  to="/looks/$lookId/edit"
                  params={{ lookId: look.id }}
                  className="look-plate-glass"
                  aria-label="Edit look"
                  onClick={() => markEditOpenedFromLook(look.id)}
                >
                  <Pencil className="size-5" />
                </Link>
              ) : null}
            </>
          ) : (
            <>
              <button
                type="button"
                className="look-plate-glass"
                aria-label="Share"
                aria-expanded={shareOpen}
                ref={shareBtnRef}
                onClick={openShare}
              >
                <Share2 className="size-5" />
              </button>
              {canEdit ? (
                <Link
                  to="/looks/$lookId/edit"
                  params={{ lookId: look.id }}
                  className="look-plate-glass"
                  aria-label="Edit look"
                  onClick={() => markEditOpenedFromLook(look.id)}
                >
                  <Pencil className="size-5" />
                </Link>
              ) : null}
              <button
                type="button"
                className="look-plate-glass"
                aria-label={saved ? "Remove saved look" : "Save look"}
                aria-pressed={saved}
                onClick={save}
              >
                <HangtagIcon className="size-5" filled={saved} />
              </button>
            </>
          )}
        </div>
      </header>
      <div className="look-plate-meta">
        {look.creditText ? <p className="text-xs text-muted-foreground">{look.creditText}</p> : null}
        {kicker || (feedFollow && look.userId) ? (
          <span className="echo-kicker-row">
            {kicker ? (
              look.userId ? (
                <CreatorLink userId={look.userId} handle={look.creatorHandle} className="look-plate-kicker">
                  {kicker}
                </CreatorLink>
              ) : (
                <p className="look-plate-kicker">{kicker}</p>
              )
            ) : null}
            {feedFollow && look.userId ? (
              <FollowButton
                creatorId={look.userId}
                name={look.creator || "this creator"}
                variant={tablet ? "text-light" : "text-ink"}
                onSheetChange={(open) => {
                  if (open) setShareOpen(false);
                  setFollowOpen(open);
                }}
              />
            ) : null}
          </span>
        ) : null}
        <h1 className="look-plate-title">{look.title || "Untitled look"}</h1>
        <span className="look-plate-rule" />
        <div className="look-plate-actions">
          <div>
            {pieceLine(look) ? (
              <p className="look-plate-pieces">{pieceLine(look)}</p>
            ) : null}
            {tablet ? null : (
              <button type="button" className="look-plate-echo" ref={echo.echoRef} aria-expanded={echo.open} onClick={startEcho}>
                <Radio className="size-4" />
                Echo
              </button>
            )}
          </div>
          {!tablet && plateShowsBarShop(flagPhone, Boolean(spotlight)) && !consentLookDock ? (
            <button
              type="button"
              className="look-plate-shop look-plate-shop-ink look-plate-shop-full"
              onClick={() => (look.tags.length ? openShopSheet(Boolean(spotlight) && !flagPhone) : toast.message("No pieces on this look yet"))}
            >
              Shop
            </button>
          ) : null}
        </div>
        {tablet ? null : (
          <p className="geo-summary">
            {describeLook({
              title: look.title,
              caption: look.caption,
              creator: look.creator,
              pieces: look.tags,
              categories: look.moods,
            })}
          </p>
        )}
        <LookReportAction look={look} />
      </div>
      </div>
      {tablet && plateShowsBarShop(flagPhone, Boolean(spotlight)) && !consentLookDock ? (
        <div className="look-plate-dock">
          <button
            type="button"
            className="look-plate-shop look-plate-shop-ink look-plate-shop-full"
            onClick={() => (look.tags.length ? openShopSheet(Boolean(spotlight) && !flagPhone) : toast.message("No pieces on this look yet"))}
          >
            Shop
          </button>
        </div>
      ) : null}
      {echo.open ? (
        <EchoLaneSection
          anchor={look}
          looks={refined}
          trail={echo.trail}
          onTrail={echo.setTrail}
          trailOn={feedTrailOn}
          phase={echoLoad.phase === "skeleton" ? "skeleton" : "ready"}
          panelRef={echo.panelRef}
          headingRef={echo.headingRef}
          onOpenLook={echo.rememberLaneScroll}
        />
      ) : null}

      <ShareSheet
        open={shareOpen}
        onClose={closeShare}
        title={look.title}
        text={look.caption || `${look.title} on Looktag`}
        url={lookShareUrl(look.id)}
        returnTo={() => shareBtnRef.current}
      />

      <LookShopSheet
        tags={look.tags}
        open={shopSheetOpen}
        onClose={() => {
          const returnToPin = !restoreShopFocus;
          setShopSheetOpen(false);
          if (returnToPin) pinOpenerRef.current?.focus({ preventScroll: true });
        }}
        onShopPiece={shop}
        onShopWhole={
          shopWholeOpensSheet(flagPhone)
            ? () => openShopSheet(false)
            : showShopWhole
              ? shopWholeLook
              : undefined
        }
        phoneWholeLook={flagPhone}
        lookSrc={look.imageSrc}
        selectedId={selectedId}
        restoreFocus={restoreShopFocus}
      />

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
